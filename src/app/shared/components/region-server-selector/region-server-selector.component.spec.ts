import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RegionServerSelectorComponent } from './region-server-selector.component';
import { ARM_WARNING } from '../architecture-badge.component';
import {
  ProviderRegion,
  ProviderWizardService,
  ServerTypeOption,
} from '../../services/provider-wizard.service';

function size(id: string, architecture: 'x86' | 'arm', pricePerHour: number): ServerTypeOption {
  return {
    id,
    name: id,
    vcpu: 2,
    ram: 4,
    disk: 40,
    storageType: 'local',
    pricePerHour,
    cpuType: 'shared',
    architecture,
    bareMetal: false,
    managedFirewall: true,
    supportsHourlyBilling: true,
    currency: 'EUR',
  };
}

const REGION: ProviderRegion = {
  id: 'fsn1',
  name: 'Falkenstein',
  country: 'DE',
  flagEmoji: '',
  available: true,
};

describe('the node size picker', () => {
  let fixture: ComponentFixture<RegionServerSelectorComponent>;

  const card = (id: string): HTMLButtonElement =>
    fixture.nativeElement.querySelector(`[data-testid="server-type-${id}"]`);

  function render(
    types: ServerTypeOption[],
    selected = '',
    hidden: ProviderRegion[] = [],
    loading = false,
  ): void {
    const wizard = {
      isRegionLoading: signal(false),
      isServerTypeLoading: signal(loading),
      serverTypeError: signal<string | null>(null),
      regionsData: signal({ hetzner: [REGION, ...hidden] }),
      offeredRegions: () => [REGION],
      serverTypesData: signal({ 'hetzner:fsn1': types }),
      loadServerTypesAllRegions: () => Promise.resolve([REGION]),
    };
    TestBed.configureTestingModule({
      imports: [RegionServerSelectorComponent],
      providers: [{ provide: ProviderWizardService, useValue: wizard }, provideRouter([])],
    });
    fixture = TestBed.createComponent(RegionServerSelectorComponent);
    fixture.componentRef.setInput('selectedProvider', 'hetzner');
    fixture.componentRef.setInput('selectedRegion', 'fsn1');
    fixture.componentRef.setInput('selectedServerTypeId', selected);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('does not call a region unavailable while its sizes are being read', () => {
    render([], '', [], true);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Reading prices');
    expect(text).not.toContain('Unavailable');
  });

  it('calls a region unavailable once it turns out to have no size', () => {
    render([]);
    expect(fixture.nativeElement.textContent).toContain('Unavailable');
  });

  it('offers a region and its sizes where the provider has no price list', () => {
    render([{ ...size('2c-4g', 'x86', 0), unpriced: true }]);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Price not available');
    expect(text).not.toContain('Estimate');
    expect(text).not.toContain('Unavailable');
    expect(text).not.toContain('€');
    expect(fixture.nativeElement.querySelector('input[type=radio]').disabled).toBeFalse();
    expect(card('2c-4g').disabled).toBeFalse();
  });

  it('prices a size with its disk and its address, and says it is an estimate', () => {
    render([
      { ...size('cx23', 'x86', 0.01), pricePerMonth: 6, addressPerMonth: 0.5, diskPerGbMonth: 0.1 },
    ]);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('from €10.50/mo');
    expect(text).toContain('€0.0162');
    expect(text).toContain('Estimate. VAT and traffic not included.');
  });

  it('names the architecture on every size', () => {
    render([size('cx23', 'x86', 0.005)]);
    expect(
      card('cx23').querySelector('[data-testid="architecture-badge"]')?.textContent?.trim(),
    ).toBe('x86');
    expect(card('cx23').disabled).toBeFalse();
    expect(card('cx23').getAttribute('title')).toBeNull();
  });

  it('offers an arm size, with the warning on hover', () => {
    render([size('cx23', 'x86', 0.005), size('cax21', 'arm', 0.006)]);
    const arm = card('cax21');
    expect(arm.disabled).toBeFalse();
    expect(arm.getAttribute('title')).toBe(ARM_WARNING);
    expect(arm.querySelector('[data-testid="architecture-badge"]')?.textContent?.trim()).toBe(
      'Arm',
    );
  });

  it('selects an arm size', () => {
    render([size('cax21', 'arm', 0.006)]);
    const picked: string[] = [];
    fixture.componentInstance.serverTypeSelected.subscribe((id) => picked.push(id));
    fixture.componentInstance.selectServerType(size('cax21', 'arm', 0.006));
    expect(picked).toEqual(['cax21']);
  });

  it('warns under the sizes once an arm size is selected', () => {
    render([size('cx23', 'x86', 0.005), size('cax21', 'arm', 0.006)], 'cax21');
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="architecture-warning"]')
        ?.textContent?.trim(),
    ).toBe(ARM_WARNING);
  });

  it('says nothing about architecture when an x86 size is selected', () => {
    render([size('cx23', 'x86', 0.005), size('cax21', 'arm', 0.006)], 'cx23');
    expect(fixture.nativeElement.querySelector('[data-testid="architecture-warning"]')).toBeNull();
  });

  it('writes the prices of a dollar provider in dollars', () => {
    render([{ ...size('vc2', 'x86', 0.0329), currency: 'USD' }]);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('from $24.02/mo');
    expect(text).toContain('~$24.02');
    expect(text).toContain('$0.0329');
    expect(text).not.toContain('€');
  });

  it('says where to change the regions only when some are left out', () => {
    render([size('cx23', 'x86', 0.005)]);
    expect(fixture.nativeElement.querySelector('[data-testid="hidden-regions"]')).toBeNull();
    TestBed.resetTestingModule();
    render([size('cx23', 'x86', 0.005)], '', [{ ...REGION, id: 'ash', name: 'Ashburn' }]);
    expect(fixture.nativeElement.textContent).not.toContain('Ashburn');
    expect(
      fixture.nativeElement.querySelector('[data-testid="change-regions"]')?.getAttribute('href'),
    ).toBe('/management/providers/hetzner');
  });

  it('prices a region from every size, arm included', () => {
    render([size('cax11', 'arm', 0.001), size('cx23', 'x86', 0.005)]);
    expect(fixture.componentInstance.cheapestByRegion()['fsn1']).toBeCloseTo(0.73);
  });
});
