import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProviderWizardService } from '../../../shared/services/provider-wizard.service';
import { ProvidersService } from '../../service/providers.service';
import { ProviderRegionsPanelComponent } from './provider-regions-panel.component';

describe('the regions of a provider', () => {
  let fixture: ComponentFixture<ProviderRegionsPanelComponent>;
  let updateRegions: jasmine.Spy;
  let chooseRegions: jasmine.Spy;

  const at = (id: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  function render(enabledRegions: string[], canChange = true): void {
    updateRegions = jasmine
      .createSpy()
      .and.callFake((provider: string, dto: { enabledRegions: string[] }) =>
        Promise.resolve({ provider, enabledRegions: dto.enabledRegions }),
      );
    chooseRegions = jasmine.createSpy();
    TestBed.configureTestingModule({
      imports: [ProviderRegionsPanelComponent],
      providers: [
        { provide: ProvidersService, useValue: { updateRegions } },
        { provide: ProviderWizardService, useValue: { chooseRegions } },
      ],
    });
    fixture = TestBed.createComponent(ProviderRegionsPanelComponent);
    fixture.componentRef.setInput('provider', {
      id: 'vultr',
      capabilities: {
        supportedRegions: [
          { id: 'fra', name: 'Frankfurt' },
          { id: 'ams', name: 'Amsterdam' },
        ],
      },
    });
    fixture.componentRef.setInput('configuration', { provider: 'vultr', enabledRegions });
    fixture.componentRef.setInput('canChange', canChange);
    fixture.detectChanges();
  }

  it('saves the regions picked and hands them to the cluster wizard', async () => {
    render(['fra']);
    at('provider-regions-edit')!.click();
    fixture.detectChanges();
    at('wizard-region-ams')!.querySelector('input')!.click();
    fixture.detectChanges();
    at('provider-regions-save')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(updateRegions).toHaveBeenCalledOnceWith('vultr', { enabledRegions: ['fra', 'ams'] });
    expect(chooseRegions).toHaveBeenCalledOnceWith('vultr', ['fra', 'ams']);
    expect(at('provider-regions-save')).toBeNull();
  });

  it('keeps the form open when saving fails', async () => {
    render(['fra']);
    updateRegions.and.rejectWith(new Error('no'));
    at('provider-regions-edit')!.click();
    fixture.detectChanges();
    at('provider-regions-save')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('The regions were not saved');
    expect(chooseRegions).not.toHaveBeenCalled();
  });

  it('cannot be left without a region', () => {
    render(['fra']);
    at('provider-regions-edit')!.click();
    fixture.detectChanges();
    at('wizard-region-fra')!.querySelector('input')!.click();
    fixture.detectChanges();
    expect((at('provider-regions-save') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('lists every region when none was chosen, and offers no change to who may not', () => {
    render([], false);
    expect(at('provider-region-fra')).not.toBeNull();
    expect(at('provider-region-ams')).not.toBeNull();
    expect(at('provider-regions-edit')).toBeNull();
  });
});
