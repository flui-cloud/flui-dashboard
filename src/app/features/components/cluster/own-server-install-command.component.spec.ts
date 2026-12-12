import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { ToastService } from '../../../shared/services/toast.service';
import { OwnServerClusterService } from '../../service/own-server-cluster.service';
import {
  OwnServerInstallCommandComponent,
  installDeadlineOf,
  ownServerHostOf,
} from './own-server-install-command.component';

describe('the install command of a cluster on a server the person owns', () => {
  it('reads the server and the wait from the create operation', () => {
    const operation = {
      metadata: {
        clusterConfig: { metadata: { byos: { host: ' 203.0.113.10 ' } } },
        installCommandDeadline: '2026-12-12T12:22:00Z',
      },
    };
    expect(ownServerHostOf(operation)).toBe('203.0.113.10');
    expect(installDeadlineOf(operation)).toBe('2026-12-12T12:22:00Z');
    expect(ownServerHostOf({ metadata: { clusterConfig: {} } })).toBeNull();
    expect(ownServerHostOf(null)).toBeNull();
    expect(installDeadlineOf(null)).toBeNull();
  });

  describe('the guide', () => {
    let installCommand: jasmine.Spy;
    let fixture: ComponentFixture<OwnServerInstallCommandComponent>;
    const page = () => fixture.nativeElement as HTMLElement;
    const RAW = 'curl -fsSL "https://api.example/x/one" | sudo bash';
    const REMOTE = `ssh root@203.0.113.10 'curl -fsSL "https://api.example/x/one" | bash'`;
    const issued = (over: Record<string, unknown> = {}) => ({
      command: RAW,
      remoteCommand: REMOTE,
      expiresAt: '2026-12-12T12:45:00Z',
      host: '203.0.113.10',
      serverName: 'edge-master',
      ...over,
    });
    const showCommand = () => {
      (
        page().querySelector('[data-testid="own-server-show-command"]') as HTMLButtonElement
      ).click();
      flush();
      fixture.detectChanges();
    };
    const shown = () => page().querySelector('[data-testid="own-server-command"]')?.textContent;

    beforeEach(() => {
      installCommand = jasmine.createSpy('installCommand').and.resolveTo(issued());
      TestBed.configureTestingModule({
        imports: [OwnServerInstallCommandComponent],
        providers: [
          { provide: OwnServerClusterService, useValue: { installCommand } },
          { provide: ToastService, useValue: { showError: jasmine.createSpy('showError') } },
        ],
      });
      fixture = TestBed.createComponent(OwnServerInstallCommandComponent);
      fixture.componentRef.setInput('clusterId', 'c-1');
      fixture.componentRef.setInput('clusterName', 'edge');
      fixture.componentRef.setInput('host', '203.0.113.10');
      fixture.componentRef.setInput('deadline', '2026-12-12T12:22:00Z');
      fixture.detectChanges();
    });

    it('walks the person through it from their own computer, assuming no shell on the server', fakeAsync(() => {
      const steps = page().querySelector('[data-testid="own-server-steps"]')!.textContent!;
      expect(steps).toContain('Open a terminal on your computer.');
      expect(steps).toContain('paste it in the terminal');
      expect(steps).toContain('Come back here.');
      expect(installCommand).not.toHaveBeenCalled();

      showCommand();

      expect(shown()).toContain(REMOTE);
      expect(page().textContent).toContain('asks for the server');
      expect(page().textContent).not.toContain('flui cluster install-command');
    }));

    it('keeps the server and the CLI as other ways, behind a button', fakeAsync(() => {
      showCommand();
      (
        page().querySelector('[data-testid="own-server-other-ways-toggle"]') as HTMLButtonElement
      ).click();
      fixture.detectChanges();

      const other = page().querySelector('[data-testid="own-server-other-ways"]')!.textContent!;
      expect(other).toContain(RAW);
      expect(other).toContain('flui cluster install-command edge --run');
    }));

    it('says the command works only until the creation stops waiting', fakeAsync(() => {
      showCommand();
      const component = fixture.componentInstance as unknown as { validUntil: () => string };
      expect(component.validUntil()).toBe('2026-12-12T12:22:00Z');
    }));

    it('falls back to the server when the API offers no form for the computer', fakeAsync(() => {
      installCommand.and.resolveTo(issued({ remoteCommand: null }));
      showCommand();

      expect(shown()).toContain(RAW);
      expect(page().textContent).toContain('run it on the server as root');
      expect(page().textContent).not.toContain('Open a terminal on your computer.');
    }));

    it('issues a new command on request', fakeAsync(() => {
      showCommand();
      installCommand.and.resolveTo(issued({ remoteCommand: REMOTE.replace('one', 'two') }));
      Array.from(page().querySelectorAll('button'))
        .find((b) => b.textContent?.includes('New command'))!
        .click();
      flush();
      fixture.detectChanges();

      expect(installCommand).toHaveBeenCalledTimes(2);
      expect(installCommand).toHaveBeenCalledWith('c-1');
      expect(shown()).toContain('/x/two');
    }));

    it('says why no command was issued', fakeAsync(() => {
      installCommand.and.rejectWith({ error: { message: 'This cluster is already installed.' } });
      showCommand();

      expect(page().textContent).toContain('This cluster is already installed.');
    }));

    it('turns into a confirmation once the server has the command', () => {
      fixture.componentRef.setInput('installing', true);
      fixture.detectChanges();

      expect(page().querySelector('[data-testid="own-server-installing"]')?.textContent).toContain(
        'has the command and is installing',
      );
      expect(page().querySelector('[data-testid="own-server-steps"]')).toBeNull();
    });
  });
});
