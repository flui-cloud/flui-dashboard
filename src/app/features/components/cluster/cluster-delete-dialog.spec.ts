import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { OwnServerClusterService } from '../../service/own-server-cluster.service';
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
    const page = () => fixture.nativeElement as HTMLElement;
    const testid = (id: string) => page().querySelector(`[data-testid="${id}"]`);

    const open = (ownServers: boolean) => {
      TestBed.configureTestingModule({
        imports: [ClusterDeleteDialog],
        providers: [
          { provide: SshAccessService, useValue: { get } },
          { provide: OwnServerClusterService, useValue: { uninstallCommand } },
        ],
      });
      fixture = TestBed.createComponent(ClusterDeleteDialog);
      fixture.componentRef.setInput('name', 'edge');
      fixture.componentRef.setInput('clusterId', 'c-1');
      fixture.componentRef.setInput('ownServers', ownServers);
      fixture.detectChanges();
      flush();
      fixture.detectChanges();
    };

    beforeEach(() => {
      get = jasmine.createSpy('get').and.returnValue(of(view()));
      uninstallCommand = jasmine.createSpy('uninstallCommand').and.resolveTo({
        command: "echo 'abc' | base64 -d | sudo sh",
        rootCommand: '',
        script: '',
      });
    });

    it('on own servers, says they are given back and warns about a server no key of the person opens', fakeAsync(() => {
      open(true);
      expect(testid('give-back-summary')?.textContent).toContain('Your servers stay yours');
      expect(testid('give-back-locked')?.textContent).toContain(
        'No key of yours opens edge-master',
      );
      expect(page().textContent).toContain('Delete even if a server cannot be given back');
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
    }));
  });
});
