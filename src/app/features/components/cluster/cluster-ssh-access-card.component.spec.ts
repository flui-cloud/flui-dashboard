import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SshAccessService, SshAccessView } from '../../service/ssh-access.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ClusterSshAccessCardComponent } from './cluster-ssh-access-card.component';

const view: SshAccessView = {
  clusterId: 'c1',
  ownServers: true,
  passwordLogin: 'on',
  withoutPersonalKey: ['own-worker'],
  nodes: [
    {
      name: 'own-master',
      reachable: true,
      passwordLogin: 'on',
      rootLogin: 'password',
      fluiRule: false,
      sshFrom: 'everyone',
      personalKeys: [
        { type: 'ssh-ed25519', fingerprint: 'SHA256:abc', comment: 'me@laptop', usable: true },
      ],
    },
    {
      name: 'own-worker',
      reachable: true,
      passwordLogin: 'on',
      rootLogin: 'password',
      fluiRule: false,
      personalKeys: [],
    },
    {
      name: 'own-gone',
      reachable: false,
      problem: 'Flui could not reach this server over SSH.',
      passwordLogin: 'unknown',
      rootLogin: 'unknown',
      fluiRule: false,
      personalKeys: [],
    },
  ],
};

describe('ClusterSshAccessCardComponent', () => {
  let addKey: jasmine.Spy;
  let setPasswordLogin: jasmine.Spy;
  let confirm: jasmine.Spy;

  function render(current: SshAccessView = view) {
    addKey = jasmine.createSpy('addKey').and.returnValue(of({ nodes: [] }));
    setPasswordLogin = jasmine
      .createSpy('setPasswordLogin')
      .and.returnValue(
        of({ nodes: [{ name: 'own-worker', outcome: 'failed', problem: 'Server said no.' }] }),
      );
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [ClusterSshAccessCardComponent],
      providers: [
        {
          provide: SshAccessService,
          useValue: { get: () => of(current), addKey, setPasswordLogin },
        },
        { provide: PermissionService, useValue: { can: () => true, load: () => undefined } },
        { provide: ConfirmService, useValue: { confirm } },
      ],
    });
    const fixture = TestBed.createComponent(ClusterSshAccessCardComponent);
    fixture.componentRef.setInput('clusterId', 'c1');
    fixture.componentRef.setInput('clusterName', 'own');
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows each server’s password login and keys, and why one could not be read', () => {
    const { el } = render();
    const text = el.textContent ?? '';
    expect(text).toContain('Your own key logs you in directly, with or without Flui.');
    expect(text).toContain('Passwords on');
    expect(text).toContain('me@laptop');
    expect(text).toContain('None');
    expect(text).toContain('Flui could not reach this server over SSH.');
    expect(text).toContain('SSH from');
    expect(text).toContain('Everyone');
  });

  it('keeps the ways in behind a button', () => {
    const { fixture, el } = render();
    expect(el.querySelector('[data-testid="ssh-access-ways"]')).toBeNull();
    (el.querySelector('[data-testid="ssh-access-how"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const ways = el.querySelector('[data-testid="ssh-access-ways"]')?.textContent ?? '';
    expect(ways).toContain('Your own key');
    expect(ways).toContain('flui ssh own/<server>');
    expect(ways).toContain("provider's console");
  });

  it('never sends a private key', () => {
    const { fixture, el } = render();
    fixture.componentInstance.adding.set(true);
    fixture.componentInstance.keyText.set(
      '-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----',
    );
    fixture.componentInstance.addKey();
    fixture.detectChanges();
    expect(addKey).not.toHaveBeenCalled();
    expect(el.textContent).toContain('never leaves your computer');
  });

  it('sends a public key line as it was pasted', () => {
    const { fixture } = render();
    fixture.componentInstance.keyText.set('  ssh-ed25519 AAAAC3Nza me@laptop \n');
    fixture.componentInstance.addKey();
    expect(addKey).toHaveBeenCalledWith('c1', 'ssh-ed25519 AAAAC3Nza me@laptop');
  });

  it('asks before turning passwords off where a server has no key, and shows what failed', async () => {
    const { fixture, el } = render();
    await fixture.componentInstance.passwordsOff(view);
    fixture.detectChanges();
    const asked = confirm.calls.mostRecent().args[0] as { body: string; confirmLabel: string };
    expect(asked.body).toContain('own-worker accept no personal key');
    expect(asked.body).toContain('Your own key and flui ssh keep working');
    expect(asked.confirmLabel).toBe('Turn off without a key');
    expect(setPasswordLogin).toHaveBeenCalledWith('c1', false, true);
    expect(el.querySelector('[data-testid="ssh-access-failures"]')?.textContent).toContain(
      'Server said no.',
    );
  });

  it('offers no guide once passwords are off, only the way back', () => {
    const { el } = render({ ...view, passwordLogin: 'off', withoutPersonalKey: [] });
    expect(el.querySelector('[data-testid="ssh-access-guide"]')).toBeNull();
    expect(el.textContent).toContain('Turn passwords back on');
  });

  it('points to flui ssh where SSH answers only Flui’s control', () => {
    const closed = { ...view.nodes[0], sshFrom: 'flui-only' as const };
    const { el } = render({ ...view, nodes: [closed, view.nodes[1]] });
    const text = el.textContent ?? '';
    expect(text).toContain('flui ssh own/own-master');
    expect(text).not.toContain('Your own key logs you in directly');
    expect(text).toContain('Flui only');
  });

  it('points to flui ssh on servers Flui bought, without an SSH from column', () => {
    const { el } = render({ ...view, ownServers: false });
    const text = el.textContent ?? '';
    expect(text).toContain('flui ssh own/own-master');
    expect(text).not.toContain('SSH from');
  });
});
