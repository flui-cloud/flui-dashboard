import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { OwnServerClusterService } from '../../service/own-server-cluster.service';
import { CopiesService } from '../../stacks/data/copies.service';
import { SshAccessService, SshAccessView } from '../../service/ssh-access.service';
import { ClusterDeleteDialog, lockedOnceGivenBack } from './cluster-delete-dialog';

const view = (over: Partial<SshAccessView> = {}): SshAccessView => ({
  clusterId: 'c-1',
  ownServers: true,
  passwordLogin: 'off',
  withoutPersonalKey: ['edge-master'],
  keyNotTried: [],
  nodes: [
    {
      name: 'edge-master',
      nodeId: 'n-edge-master',
      reachable: true,
      passwordLogin: 'off',
      rootLogin: 'keys',
      fluiRule: true,
      personalKeys: [],
    },
  ],
  ...over,
});

const none = { total: 0, withoutBackup: 0, hidden: 0, listed: [] };

describe('deleting a cluster', () => {
  it('names the servers only the provider console would open once given back', () => {
    expect(lockedOnceGivenBack(view())).toEqual(['edge-master']);
    expect(
      lockedOnceGivenBack(view({ nodes: [{ ...view().nodes[0], passwordLogin: 'on' }] })),
    ).toEqual([]);
    expect(lockedOnceGivenBack(view({ withoutPersonalKey: [] }))).toEqual([]);
    expect(lockedOnceGivenBack(null)).toEqual([]);
  });

  describe('the dialog', () => {
    let fixture: ComponentFixture<ClusterDeleteDialog>;
    let get: jasmine.Spy;
    let uninstallCommand: jasmine.Spy;
    let onCluster: jasmine.Spy;
    const page = () => fixture.nativeElement as HTMLElement;
    const testid = (id: string) => page().querySelector(`[data-testid="${id}"]`);

    const open = (ownServers: boolean, failed = false) => {
      TestBed.configureTestingModule({
        imports: [ClusterDeleteDialog],
        providers: [
          provideRouter([]),
          { provide: SshAccessService, useValue: { get } },
          { provide: OwnServerClusterService, useValue: { uninstallCommand } },
          { provide: CopiesService, useValue: { onCluster } },
        ],
      });
      fixture = TestBed.createComponent(ClusterDeleteDialog);
      fixture.componentRef.setInput('name', 'edge');
      fixture.componentRef.setInput('clusterId', 'c-1');
      fixture.componentRef.setInput('ownServers', ownServers);
      fixture.componentRef.setInput('failed', failed);
      fixture.componentRef.setInput('reason', failed ? 'edge-worker is locked.' : undefined);
      fixture.detectChanges();
      flush();
      fixture.detectChanges();
    };

    beforeEach(() => {
      get = jasmine.createSpy('get').and.returnValue(of(view()));
      onCluster = jasmine
        .createSpy('onCluster')
        .and.resolveTo({ instances: [], applications: none });
      uninstallCommand = jasmine.createSpy('uninstallCommand').and.resolveTo({
        command: "echo 'abc' | base64 -d | sudo sh",
        rootCommand: '',
        script: '',
      });
    });

    it('says how many applications go, and lists them only when asked', fakeAsync(() => {
      onCluster.and.resolveTo({
        instances: [],
        applications: {
          total: 2,
          withoutBackup: 1,
          hidden: 1,
          listed: [{ id: 'a1', name: 'db', holdsData: true, lastBackupAt: null }],
        },
      });
      open(false);
      expect(testid('cluster-applications')?.textContent).toContain(
        '2 applications are lost with it. 1 keeps data with no backup.',
      );
      expect(testid('cluster-applications')?.textContent).not.toContain('db');
      (testid('cluster-applications-toggle') as HTMLButtonElement).click();
      fixture.detectChanges();
      const list = testid('cluster-applications');
      expect(list?.querySelector('a')?.getAttribute('href')).toBe('/apps/applications/a1');
      expect(list?.textContent).toContain('No backup');
      expect(list?.textContent).toContain('And 1 you cannot see.');
    }));

    it('never reads an unanswered list as no applications', fakeAsync(() => {
      onCluster.and.resolveTo({ instances: [], applications: null });
      open(false);
      expect(testid('cluster-applications-unread')).not.toBeNull();
    }));

    it('on own servers, says they are given back and warns about a server no key of the person opens', fakeAsync(() => {
      open(true);
      expect(testid('give-back-summary')?.textContent).toContain('Your servers stay yours');
      expect(testid('give-back-locked')?.textContent).toContain(
        'No key of yours opens edge-master',
      );
      expect(testid('remove-anyway')).toBeNull();
      expect(get).toHaveBeenCalledWith('c-1');
    }));

    it('shows the command to give a server back by hand only when asked', fakeAsync(() => {
      open(true);
      expect(testid('give-back-command')).toBeNull();
      expect(uninstallCommand).not.toHaveBeenCalled();

      (testid('give-back-by-hand-toggle') as HTMLButtonElement).click();
      flush();
      fixture.detectChanges();

      expect(testid('give-back-command')?.textContent).toContain('base64 -d | sudo sh');
    }));

    it('stays quiet when the servers cannot be read', fakeAsync(() => {
      get.and.returnValue(throwError(() => new Error('down')));
      open(true);
      expect(testid('give-back-locked')).toBeNull();
      expect(testid('give-back-summary')).not.toBeNull();
    }));

    it('on cloud servers, says nothing about giving back and reads nothing', fakeAsync(() => {
      open(false);
      expect(testid('give-back-summary')).toBeNull();
      expect(testid('give-back-by-hand-toggle')).toBeNull();
      expect(page().textContent).toContain('It cannot be undone.');
      expect(get).not.toHaveBeenCalled();
      expect(testid('cluster-instances')).toBeNull();
    }));

    it('never offers to leave things behind on a first deletion', fakeAsync(() => {
      open(false);
      const asked: { removeAnyway: boolean }[] = [];
      fixture.componentInstance.confirmed.subscribe((c) => asked.push(c));
      expect(page().querySelector('input[type="checkbox"]')).toBeNull();
      expect(testid('remove-anyway')).toBeNull();
      (testid('confirm-delete') as HTMLButtonElement).click();
      expect(asked).toEqual([{ removeAnyway: false }]);
    }));

    it('after a deletion that failed, says why and offers to retry or to remove it anyway', fakeAsync(() => {
      open(false, true);
      const asked: { removeAnyway: boolean }[] = [];
      fixture.componentInstance.confirmed.subscribe((c) => asked.push(c));
      expect(testid('delete-failed')?.textContent).toContain('edge-worker is locked.');
      expect(testid('confirm-delete')?.textContent).toContain('Try again');
      (testid('confirm-delete') as HTMLButtonElement).click();
      (testid('remove-anyway') as HTMLButtonElement).click();
      expect(asked).toEqual([{ removeAnyway: false }, { removeAnyway: true }]);
    }));

    it('lists the temporary instances that are lost with it', fakeAsync(() => {
      onCluster.and.resolveTo({
        instances: [
          { id: 'i-1', name: 'Shop · try-1', state: 'ready' },
          { id: 'i-2', name: 'Shop · try-2', state: 'removal_blocked' },
        ],
        applications: none,
      });
      open(false);
      expect(onCluster).toHaveBeenCalledWith('c-1');
      expect(testid('cluster-instances')?.textContent).toContain('Shop · try-1');
      expect(testid('cluster-instances')?.textContent).toContain('Removal blocked');
    }));

    it('says so when they could not be read', fakeAsync(() => {
      onCluster.and.rejectWith(new Error('down'));
      open(false);
      expect(testid('cluster-instances-unread')).not.toBeNull();
    }));
  });
});
