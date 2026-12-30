import { TestBed } from '@angular/core/testing';
import { testStack } from '../testing/stack-fixture';
import { CopiedStacks } from './copied-stacks.service';
import { StacksService } from './stacks.service';

describe('which stacks were made with data of another', () => {
  it('marks them by stack, whatever a project that does not answer hides', async () => {
    const copiedData = {
      from: 'Shop',
      at: '2026-12-27T10:00:00Z',
      notAnonymized: false,
      reachesOriginal: true,
    };
    const list = async (project: string) => {
      if (project === 'p2') throw new Error('no answer');
      return [testStack(), testStack({ id: 's2', copiedData })];
    };
    TestBed.configureTestingModule({
      providers: [{ provide: StacksService, useValue: { list } }],
    });
    const marks = await TestBed.inject(CopiedStacks).marksIn(['p1', 'p2']);
    expect([...marks]).toEqual([['s2', { tone: 'warning', label: 'Real data' }]]);
  });
});
