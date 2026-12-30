import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { EmailsComponent } from '../../features/components/account/emails.component';
import { EmailsScreen } from '../../phone/screens/emails.screen';
import { AccountService } from '../api/api/account.service';
import { AlertsService } from '../api/api/alerts.service';

const pages: [string, Type<unknown>][] = [
  ['on a computer', EmailsComponent],
  ['on a phone', EmailsScreen],
];

for (const [where, page] of pages) {
  describe(`what Flui emails you about, ${where}`, () => {
    const account = {
      emailChoicesControllerChosen: jasmine.createSpy('chosen'),
      emailChoicesControllerChoose: jasmine.createSpy('choose'),
    };
    const alerts = {
      alertDestinationsControllerList: jasmine.createSpy('list'),
      alertDestinationsControllerUpdate: jasmine.createSpy('update'),
      alertDestinationsControllerSetAdmins: jasmine.createSpy('admins'),
    };
    const topic = (name: string, on = true, onlyWarnings = false) => ({
      topic: name,
      label: `About ${name}`,
      on,
      onlyWarnings,
    });
    const answer = (topics: object[], warnings = true) =>
      account.emailChoicesControllerChosen.and.returnValue(
        of({ available: true, warnings, topics }),
      );

    async function shown(query: Record<string, string> = {}) {
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: AccountService, useValue: account },
          { provide: AlertsService, useValue: alerts },
          {
            provide: ActivatedRoute,
            useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
          },
        ],
      });
      const fixture = TestBed.createComponent(page);
      fixture.autoDetectChanges();
      const settle = async () => {
        await new Promise((done) => setTimeout(done, 20));
        await fixture.whenStable();
      };
      await settle();
      const el = fixture.nativeElement as HTMLElement;
      const row = (key: string) => el.querySelector<HTMLElement>(`[data-key="${key}"]`);
      const flip = async (key: string) => {
        row(key)!.querySelector('button')!.click();
        await settle();
      };
      return { el, row, flip };
    }

    beforeEach(() => {
      for (const spy of [...Object.values(account), ...Object.values(alerts)]) {
        spy.calls.reset();
        spy.and.returnValue(of({}));
      }
      alerts.alertDestinationsControllerList.and.returnValue(
        of([
          { id: 'd1', kind: 'email', target: 'oncall@example.test', enabled: true },
          { id: 'd2', kind: 'webhook', target: 'https://example.test', enabled: true },
        ]),
      );
    });

    it('opens on what the email was about and turns it off', async () => {
      answer([topic('servers'), topic('sign-in-attempts', true, true)]);
      const { row, flip } = await shown({ about: 'sign-in-attempts' });
      const asked = row('sign-in-attempts')!;
      expect(asked.dataset['asked']).toBe('true');
      expect(asked.contains(document.activeElement)).toBeTrue();

      answer([topic('servers'), topic('sign-in-attempts', false, true)]);
      await flip('sign-in-attempts');
      expect(account.emailChoicesControllerChoose).toHaveBeenCalledOnceWith('sign-in-attempts', {
        on: false,
      });
      expect(row('sign-in-attempts')!.querySelector('button')!.ariaChecked).toBe('false');
    });

    it('stops the address an email was sent to', async () => {
      answer([topic('servers')]);
      const { row, flip } = await shown({ address: 'd1' });
      expect(row('d1')!.dataset['asked']).toBe('true');
      expect(row('d2')).toBeNull();
      await flip('d1');
      expect(alerts.alertDestinationsControllerUpdate).toHaveBeenCalledOnceWith('d1', {
        enabled: false,
      });
      await flip('warnings');
      expect(alerts.alertDestinationsControllerSetAdmins).toHaveBeenCalledOnceWith({
        warnings: false,
      });
    });

    it('keeps the installation to who runs it', async () => {
      answer([topic('applications'), topic('backups')]);
      const { row } = await shown();
      expect(row('warnings')).toBeNull();
      expect(alerts.alertDestinationsControllerList).not.toHaveBeenCalled();
    });

    it('explains an email this person cannot stop', async () => {
      answer([topic('applications')]);
      expect((await shown({ address: 'd1' })).el.textContent).toContain(
        'Only who runs the installation can stop that email',
      );
    });

    it('does not call a saved change undone when the page cannot be read again', async () => {
      answer([topic('applications')]);
      const { el, flip } = await shown();
      account.emailChoicesControllerChosen.and.returnValue(throwError(() => new Error('no')));
      await flip('applications');
      expect(el.textContent).toContain('Saved, but Flui did not answer');
      expect(el.textContent).not.toContain('That did not work');
    });

    it('says so when nothing changed, and when Flui does not answer', async () => {
      answer([topic('applications')]);
      const { el, flip } = await shown();
      account.emailChoicesControllerChoose.and.returnValue(throwError(() => new Error('no')));
      await flip('applications');
      expect(el.textContent).toContain('That did not work. Try again.');

      TestBed.resetTestingModule();
      account.emailChoicesControllerChosen.and.returnValue(throwError(() => new Error('no')));
      expect((await shown()).el.textContent).toContain('Flui did not answer');
    });
  });
}
