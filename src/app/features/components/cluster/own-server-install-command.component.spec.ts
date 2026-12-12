import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { ToastService } from '../../../shared/services/toast.service';
import { OwnServerClusterService } from '../../service/own-server-cluster.service';
import {
  OwnServerInstallCommandComponent,
  ownServerHostOf,
} from './own-server-install-command.component';

describe('the install command of a cluster on a server the person owns', () => {
  it('reads the server from the create operation', () => {
    expect(
      ownServerHostOf({
        metadata: { clusterConfig: { metadata: { byos: { host: ' 203.0.113.10 ' } } } },
      }),
    ).toBe('203.0.113.10');
    expect(ownServerHostOf({ metadata: { clusterConfig: {} } })).toBeNull();
    expect(ownServerHostOf(null)).toBeNull();
  });

  describe('the panel', () => {
    let installCommand: jasmine.Spy;
    let fixture: ComponentFixture<OwnServerInstallCommandComponent>;
    const page = () => fixture.nativeElement as HTMLElement;
    const issued = (command: string) => ({
      command,
      expiresAt: '2026-12-12T10:00:00Z',
      host: '203.0.113.10',
      serverName: 'edge-master',
    });

    beforeEach(() => {
      installCommand = jasmine.createSpy('installCommand');
      TestBed.configureTestingModule({
        imports: [OwnServerInstallCommandComponent],
        providers: [
          { provide: OwnServerClusterService, useValue: { installCommand } },
          { provide: ToastService, useValue: { showError: jasmine.createSpy('showError') } },
        ],
      });
      fixture = TestBed.createComponent(OwnServerInstallCommandComponent);
      fixture.componentRef.setInput('clusterId', 'c-1');
      fixture.componentRef.setInput('host', '203.0.113.10');
      fixture.detectChanges();
    });

    it('issues a command only when asked, and a new one on request', fakeAsync(() => {
      expect(installCommand).not.toHaveBeenCalled();
      expect(page().textContent).toContain('203.0.113.10');

      installCommand.and.resolveTo(issued('curl one | sudo bash'));
      (
        page().querySelector('[data-testid="own-server-show-command"]') as HTMLButtonElement
      ).click();
      flush();
      fixture.detectChanges();
      expect(page().querySelector('[data-testid="own-server-command"]')?.textContent).toContain(
        'curl one',
      );

      installCommand.and.resolveTo(issued('curl two | sudo bash'));
      const again = Array.from(page().querySelectorAll('button')).find((b) =>
        b.textContent?.includes('New command'),
      )!;
      again.click();
      flush();
      fixture.detectChanges();
      expect(installCommand).toHaveBeenCalledTimes(2);
      expect(installCommand).toHaveBeenCalledWith('c-1');
      expect(page().querySelector('[data-testid="own-server-command"]')?.textContent).toContain(
        'curl two',
      );
    }));

    it('says why no command was issued', fakeAsync(() => {
      installCommand.and.rejectWith({ error: { message: 'This cluster is already installed.' } });
      (
        page().querySelector('[data-testid="own-server-show-command"]') as HTMLButtonElement
      ).click();
      flush();
      fixture.detectChanges();

      expect(page().textContent).toContain('This cluster is already installed.');
    }));
  });
});
