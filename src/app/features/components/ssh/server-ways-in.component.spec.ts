import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SshAccessNode } from '../../service/ssh-access.service';
import { ServerWaysInComponent } from './server-ways-in.component';

const key = { type: 'ssh-ed25519', fingerprint: 'SHA256:abc', comment: 'me', usable: true };

const node = (over: Partial<SshAccessNode> = {}): SshAccessNode => ({
  name: 'own-master',
  nodeId: 'n-1',
  address: '203.0.113.5',
  port: 22,
  user: 'root',
  reachable: true,
  passwordLogin: 'off',
  rootLogin: 'keys',
  fluiRule: true,
  personalKeys: [key],
  sshFrom: 'everyone',
  ...over,
});

function render(n: SshAccessNode, options: { ownServers?: boolean; browser?: boolean } = {}) {
  TestBed.configureTestingModule({
    imports: [ServerWaysInComponent],
    providers: [provideRouter([])],
  });
  const fixture = TestBed.createComponent(ServerWaysInComponent);
  fixture.componentRef.setInput('clusterId', 'c1');
  fixture.componentRef.setInput('clusterName', 'own');
  fixture.componentRef.setInput('ownServers', options.ownServers ?? true);
  fixture.componentRef.setInput('node', n);
  fixture.componentRef.setInput('browserTerminal', options.browser ?? false);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const text = (id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent ?? '';
  return { fixture, el, text };
}

describe('the ways into one server', () => {
  it('starts with your own key on a server you brought, then flui ssh and the console', () => {
    const { el, text } = render(node());
    expect(text('command-own-key')).toBe('ssh root@203.0.113.5');
    expect(text('command-flui-ssh')).toBe('flui ssh own/own-master');
    expect(text('way-console')).toContain('root password');
    expect(el.querySelector('[data-testid="way-browser"]')).toBeNull();
  });

  it('gives the port and account the server is reached on', () => {
    const { text } = render(node({ port: 2222, user: 'admin' }));
    expect(text('command-own-key')).toBe('ssh -p 2222 admin@203.0.113.5');
  });

  it('sends you to add a key where none is accepted yet', () => {
    const { el, text } = render(node({ personalKeys: [] }));
    expect(el.querySelector('[data-testid="command-own-key"]')).toBeNull();
    expect(text('way-own-key')).toContain('Add your key');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/cluster/c1/security');
  });

  it('leaves out your own key where SSH answers only Flui’s control', () => {
    const { el, text } = render(node({ sshFrom: 'flui-only' }));
    expect(el.querySelector('[data-testid="way-own-key"]')).toBeNull();
    expect(text('way-flui-ssh')).toContain("answers only Flui's control");
  });

  it('says where your key works on a server Flui bought', () => {
    const { text } = render(node({ sshFrom: undefined }), { ownServers: false });
    expect(text('way-own-key')).toContain('firewall lets in');
  });

  it('offers a shell in the browser only where the operator turned it on', () => {
    const { fixture, el } = render(node(), { browser: true });
    let opened = false;
    fixture.componentInstance.openInBrowser.subscribe(() => (opened = true));
    (el.querySelector('[data-testid="way-browser"] button') as HTMLButtonElement).click();
    expect(opened).toBeTrue();
  });
});
