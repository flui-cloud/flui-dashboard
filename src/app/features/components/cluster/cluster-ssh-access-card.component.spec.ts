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
  keyNotTried: [],
  nodes: [
    {
      name: 'own-master',
      nodeId: 'n-own-master',
      address: '203.0.113.5',
      port: 22,
      user: 'root',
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
      nodeId: 'n-own-worker',
      reachable: true,
      passwordLogin: 'on',
      rootLogin: 'password',
      fluiRule: false,
      personalKeys: [],
    },
    {
      name: 'own-gone',
      nodeId: 'n-own-gone',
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

  let get: jasmine.Spy;

  function render(current: SshAccessView = view, later?: SshAccessView) {
    addKey = jasmine.createSpy('addKey').and.returnValue(of({ nodes: [] }));
    setPasswordLogin = jasmine
      .createSpy('setPasswordLogin')
      .and.returnValue(
        of({ nodes: [{ name: 'own-worker', outcome: 'failed', problem: 'Server said no.' }] }),
      );
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    get = jasmine.createSpy('get').and.returnValues(of(current), of(later ?? current));
    TestBed.configureTestingModule({
      imports: [ClusterSshAccessCardComponent],
      providers: [
        {
          provide: SshAccessService,
          useValue: { get, addKey, setPasswordLogin },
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
    expect(setPasswordLogin).toHaveBeenCalledWith('c1', false, { withoutPersonalKey: true });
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
  describe('trying the key before passwords go off', () => {
    const keyed: SshAccessView = {
      ...view,
      withoutPersonalKey: [],
      keyNotTried: ['own-master'],
      nodes: [view.nodes[0]],
    };
    const proven: SshAccessView = {
      ...keyed,
      keyNotTried: [],
      nodes: [
        {
          ...view.nodes[0],
          personalKeys: [{ ...view.nodes[0].personalKeys[0], lastLogin: '2026-12-12T10:00:00Z' }],
        },
      ],
    };
    const button = (el: HTMLElement, id: string) =>
      el.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;

    it('shows three steps and makes trying the key the next one', () => {
      const { el } = render(keyed);
      expect(button(el, 'ssh-access-try-key').textContent).toContain('2. Try your key');
      expect(button(el, 'ssh-access-try-key').className).toContain('fl-btn--primary');
      expect(button(el, 'ssh-access-passwords-off').textContent).toContain('3. Turn passwords off');
      expect(button(el, 'ssh-access-passwords-off').className).not.toContain('fl-btn--primary');
    });

    it('gives the command that refuses passwords, and sees the login once checked', () => {
      const { fixture, el } = render(keyed, proven);
      button(el, 'ssh-access-try-key').click();
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="ssh-access-try-command"]')?.textContent).toContain(
        'ssh -o PreferredAuthentications=publickey root@203.0.113.5',
      );
      expect(el.querySelector('[data-testid="ssh-access-try"]')?.textContent).toContain(
        'Not seen yet',
      );
      button(el, 'ssh-access-try-check').click();
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="ssh-access-try"]')?.textContent).toContain(
        'with me@laptop',
      );
    });

    it('asks again before turning passwords off with a key that has not logged in', async () => {
      const { fixture } = render(keyed);
      await fixture.componentInstance.passwordsOff(keyed);
      const asked = confirm.calls.mostRecent().args[0] as {
        body: string;
        confirmLabel: string;
        destructive: boolean;
      };
      expect(asked.body).toContain('Your key has not logged in to own-master yet');
      expect(asked.confirmLabel).toBe('Turn off without trying');
      expect(asked.destructive).toBeTrue();
      expect(setPasswordLogin).toHaveBeenCalledWith('c1', false, { withoutTriedKey: true });
    });

    it('turns passwords off as the next step once the key has logged in', () => {
      const { el } = render(proven);
      expect(button(el, 'ssh-access-passwords-off').className).toContain('fl-btn--primary');
    });
  });
});
