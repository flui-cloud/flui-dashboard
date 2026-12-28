import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ProjectRemoval, ProjectsService } from '../../service/projects.service';
import { HeldInstancesConfirm } from '../../stacks/ui/held-instances-dialog';
import { ProjectDeletion } from './project-deletion';

const PROJECT = { id: 'p1', name: 'Shop', slug: 'shop' };
const NOTHING: ProjectRemoval = { deleted: false, leaving: false, held: [] };
const HELD: ProjectRemoval = {
  ...NOTHING,
  held: [{ id: 'i1', name: 'Shop (a1)', state: 'ready' }],
};

describe('deleting a project', () => {
  let remove: jasmine.Spy;
  let agree: jasmine.Spy;
  let said: jasmine.Spy;
  const ask = () => TestBed.inject(ProjectDeletion).ask(PROJECT);

  beforeEach(() => {
    remove = jasmine.createSpy('remove').and.resolveTo({ ...NOTHING, deleted: true });
    agree = jasmine.createSpy('ask').and.resolveTo(true);
    said = jasmine.createSpy('showInfo');
    TestBed.configureTestingModule({
      providers: [
        { provide: ProjectsService, useValue: { remove } },
        { provide: ConfirmService, useValue: { confirm: async () => true } },
        { provide: HeldInstancesConfirm, useValue: { ask: agree } },
        { provide: ToastService, useValue: { showInfo: said } },
      ],
    });
  });

  it('asks nothing more when there are no temporary instances', async () => {
    expect(await ask()).toBeTrue();
    expect(agree).not.toHaveBeenCalled();
  });

  it('removes them only once agreed, and says that the project waits for them', async () => {
    remove.and.returnValues(Promise.resolve(HELD), Promise.resolve({ ...NOTHING, leaving: true }));
    expect(await ask()).toBeFalse();
    expect(remove.calls.allArgs()).toEqual([['p1'], ['p1', ['i1']]]);
    expect(said).toHaveBeenCalled();
  });

  it('asks again when another one came meanwhile', async () => {
    remove.and.returnValues(
      Promise.resolve(HELD),
      Promise.resolve({ ...HELD, held: [...HELD.held, { ...HELD.held[0], id: 'i2' }] }),
      Promise.resolve({ ...NOTHING, leaving: true }),
    );
    await ask();
    expect(agree).toHaveBeenCalledTimes(2);
    expect(remove.calls.mostRecent().args).toEqual(['p1', ['i1', 'i2']]);
  });

  it('changes nothing when somebody would rather keep them', async () => {
    remove.and.resolveTo(HELD);
    agree.and.resolveTo(false);
    expect(await ask()).toBeFalse();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
