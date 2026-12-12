import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { ClusterService } from '../../service/cluster.service';
import { QuickSshService } from '../../service/quick-ssh.service';
import { SshAccessService, SshAccessView } from '../../service/ssh-access.service';
import { TerminalAvailabilityService } from '../../service/terminal-availability.service';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { QuickSshOverlayComponent } from './quick-ssh-overlay.component';

const server = (name: string) => ({
  name,
  nodeId: `n-${name}`,
  address: '203.0.113.5',
  port: 22,
  user: 'root',
  reachable: true,
  passwordLogin: 'off' as const,
  rootLogin: 'keys' as const,
  fluiRule: true,
  personalKeys: [],
  sshFrom: 'everyone' as const,
});

const view = (...names: string[]): SshAccessView => ({
  clusterId: 'c1',
  ownServers: true,
  passwordLogin: 'off',
  withoutPersonalKey: [],
  keyNotTried: [],
  nodes: names.map(server),
});

describe('the SSH panel of the top bar', () => {
  async function render(current: SshAccessView, browserTerminal = false) {
    const get = jasmine.createSpy('get').and.returnValue(of(current));
    TestBed.configureTestingModule({
      imports: [QuickSshOverlayComponent],
      providers: [
        provideRouter([]),
        {
          provide: ClusterService,
          useValue: {
            clusters: signal([{ id: 'c1', name: 'own', status: 'active' }]),
            loadClusters: () => Promise.resolve(),
          },
        },
        { provide: SshAccessService, useValue: { get } },
        {
          provide: TerminalAvailabilityService,
          useValue: { browserTerminal: signal(browserTerminal), load: () => undefined },
        },
        { provide: MaskModeService, useValue: { enabled: signal(false) } },
      ],
    });
    const fixture = TestBed.createComponent(QuickSshOverlayComponent);
    const ssh = TestBed.inject(QuickSshService);
    ssh.open();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, ssh, get };
  }

  const click = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label))?.click();

  it('says shells open from your own computer, and leads from a cluster to its commands', async () => {
    const { fixture, el, get } = await render(view('own-master'));
    expect(el.textContent).toContain('Shells open from your own computer');
    click(el, 'own');
    fixture.detectChanges();
    expect(get).toHaveBeenCalledWith('c1');
    expect(el.querySelector('[data-testid="command-flui-ssh"]')?.textContent).toBe(
      'flui ssh own/own-master',
    );
    expect(el.querySelector('[data-testid="way-browser"]')).toBeNull();
  });

  it('opens on the server another page asked for', async () => {
    const { fixture, el, ssh } = await render(view('own-master', 'own-worker'));
    ssh.showWaysIn({ clusterId: 'c1', clusterName: 'own', serverName: 'own-worker' });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="command-flui-ssh"]')?.textContent).toBe(
      'flui ssh own/own-worker',
    );
  });

  it('opens a browser shell on the node only where the operator turned it on', async () => {
    const { fixture, el, ssh } = await render(view('own-master'), true);
    click(el, 'own');
    fixture.detectChanges();
    spyOn(ssh, 'setSession');
    click(el, 'Open a shell here');
    expect(ssh.setSession).toHaveBeenCalledWith(
      jasmine.objectContaining({ serverId: 'n-own-master', serverName: 'own-master' }),
    );
  });
});
