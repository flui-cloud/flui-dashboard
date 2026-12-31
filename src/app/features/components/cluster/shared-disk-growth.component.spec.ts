import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { InfrastructureClustersService } from '../../../core/api/api/infrastructureClusters.service';
import { SharedDiskGrowthComponent } from './shared-disk-growth.component';

describe('enlarging the disk the apps share', () => {
  let fixture: ComponentFixture<SharedDiskGrowthComponent>;
  let expand: jasmine.Spy;
  let grown: number;

  const q = <T extends HTMLElement>(selector: string) =>
    fixture.nativeElement.querySelector(selector) as T;
  const press = async (id: string) => {
    q(`[data-testid="${id}"]`).click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = (size: string) => {
    const input = q<HTMLInputElement>('#shared-disk-size');
    input.value = size;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    grown = 0;
    expand = jasmine.createSpy('expand').and.returnValue(of({ metadata: {} }));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: InfrastructureClustersService,
          useValue: { clustersControllerExpandSharedVolume: expand },
        },
      ],
    });
    fixture = TestBed.createComponent(SharedDiskGrowthComponent);
    fixture.componentRef.setInput('clusterId', 'c1');
    fixture.componentRef.setInput('sizeGb', 20);
    fixture.componentInstance.grown.subscribe(() => grown++);
    fixture.detectChanges();
  });

  it('proposes ten more, and sends the size chosen', async () => {
    await press('disk-grow');
    expect(q<HTMLInputElement>('#shared-disk-size').value).toBe('30');
    type('40');
    await press('disk-grow-confirm');
    expect(expand).toHaveBeenCalledOnceWith('c1', { targetSizeGb: 40 });
    expect(grown).toBe(1);
    expect(q('fl-alert')).toBeNull();
  });

  it('cannot shrink it or leave it as it is', async () => {
    await press('disk-grow');
    for (const size of ['10', '20', '']) {
      type(size);
      expect(q<HTMLButtonElement>('[data-testid="disk-grow-confirm"]').disabled).toBeTrue();
    }
  });

  it('says when the server does not use the space yet, and lets the same size finish it', async () => {
    expand.and.returnValue(of({ metadata: { fsResizeWarning: 'timed out' } }));
    await press('disk-grow');
    await press('disk-grow-confirm');
    expect(q('fl-alert').textContent).toContain('does not use the new space yet');
    fixture.componentRef.setInput('sizeGb', 30);
    fixture.detectChanges();
    await press('disk-grow');
    expect(q<HTMLInputElement>('#shared-disk-size').value).toBe('30');
    expect(q<HTMLButtonElement>('[data-testid="disk-grow-confirm"]').disabled).toBeFalse();
  });

  it('repeats what the server answers when it refuses', async () => {
    expand.and.returnValue(throwError(() => ({ error: { message: 'Not on this provider.' } })));
    await press('disk-grow');
    await press('disk-grow-confirm');
    expect(q('fl-alert').textContent).toContain('Not on this provider.');
    expect(grown).toBe(0);
  });
});
