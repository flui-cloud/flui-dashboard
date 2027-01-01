import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { CostsComponent } from './costs.component';
import { ProvidersService } from '../../service/providers.service';
import { CostsService } from '../../service/costs.service';
import { Costs } from '../../model/costs.models';

const m = (month: string, current: boolean, spent: number, forecast: number | null = null) => ({
  month,
  current,
  spentNet: spent,
  spentGross: null,
  forecastNet: current ? forecast : null,
  forecastGross: null,
});

const COSTS: Costs = {
  currency: 'EUR',
  months: ['2026-08', '2026-09'],
  totals: [m('2026-08', false, 20.004), m('2026-09', true, 11.2449, 12.3051)],
  providers: [
    {
      provider: 'hetzner',
      priced: true,
      billedAs: 'Billed by the hour, never more than the monthly price in one month',
      pricingUrl: 'https://www.hetzner.com/cloud#pricing',
      vatIncluded: true,
      vatRatePercent: '19',
      months: [m('2026-08', false, 20.004), m('2026-09', true, 11.2449, 12.3051)],
      clusters: [
        {
          clusterId: 'c2',
          clusterName: 'wc-1',
          region: 'nbg1',
          removed: true,
          months: [m('2026-08', false, 3), m('2026-09', true, 0.3, 0.3)],
          unpriced: 0,
          listPriced: 0,
        },
      ],
      unpriced: 0,
      listPriced: 2,
      note: null,
    },
    {
      provider: 'byos',
      priced: false,
      billedAs: null,
      vatIncluded: false,
      vatRatePercent: null,
      months: [m('2026-08', false, 0), m('2026-09', true, 0, 0)],
      clusters: [],
      unpriced: 1,
      listPriced: 0,
      note: 'Flui has no price list for this provider: the machines are counted, not priced. You pay it directly.',
    },
  ],
  recordedSince: '2026-05-12T08:00:00.000Z',
  notes: ['Traffic above what each machine includes is not counted.'],
  calculatedAt: '2026-09-26T14:00:00.000Z',
};

describe('the Costs page', () => {
  const render = async (costs: Costs | null, error: string | null = null) => {
    const load = jasmine.createSpy('load').and.resolveTo();
    await TestBed.configureTestingModule({
      imports: [CostsComponent],
      providers: [
        {
          provide: CostsService,
          useValue: { costs: signal(costs), loading: signal(false), error: signal(error), load },
        },
        {
          provide: ProvidersService,
          useValue: { nameOf: (id: string) => (id === 'aws' ? 'Amazon Web Services' : id) },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CostsComponent);
    fixture.detectChanges();
    const amounts = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('td.is-num'),
    ).map((cell) => cell.textContent!.trim());
    const months = (fixture.nativeElement as HTMLElement).querySelector('select')!;
    const selected = months.selectedOptions[0]?.textContent?.trim();
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).map(
      (a) => a.href,
    );
    return { text: fixture.nativeElement.textContent as string, load, amounts, links, selected };
  };

  it('shows spent, expected and last month, month by month and provider by provider', async () => {
    const { text, load, amounts, links, selected } = await render(COSTS);
    expect(load).toHaveBeenCalledWith(6);
    expect(selected).toBe('Last 6 months');
    expect(text).toContain('Spent this month');
    expect(text).toContain('€11.24');
    expect(text).toContain('€12.31');
    expect(text).toContain('Aug 2026');
    expect(text).toContain('€20.00');
    expect(text).toContain('wc-1');
    expect(text).toContain('deleted');
    expect(text).toContain('19% VAT on this account');
    expect(text).toContain('Estimated from list prices');
    expect(links).toEqual(['https://www.hetzner.com/cloud#pricing']);
    expect(text).toContain('not priced');
    expect(text).toContain('Your own server');
    expect(text).toContain("priced at today's list price");
    expect(amounts.length).toBeGreaterThan(0);
    for (const amount of amounts) expect(amount).toMatch(/^(€[\d,]+\.\d{2}|—)$/);
  });

  it('shows the totals of each currency apart and never adds them', async () => {
    const dollars = [m('2026-08', false, 24), m('2026-09', true, 10, 24)];
    const { text, amounts } = await render({
      ...COSTS,
      providers: [
        COSTS.providers[0],
        {
          ...COSTS.providers[0],
          provider: 'aws',
          currency: 'USD',
          months: dollars,
          clusters: [],
        },
      ],
      others: [{ currency: 'USD', months: COSTS.months, totals: dollars }],
    });
    expect(text).toContain('All providers in EUR');
    expect(text).toContain('All providers in USD');
    expect(text).toContain('Also in USD');
    expect(text).toContain('Amazon Web Services');
    expect(amounts).toContain('$24.00');
    expect(amounts).toContain('€20.00');
    expect(text).not.toContain('€24.00');
    expect(text).not.toContain('€44.00');
  });

  it('says nothing is recorded instead of drawing an empty table', async () => {
    const { text } = await render({ ...COSTS, providers: [] });
    expect(text).toContain('Nothing recorded yet');
    expect(text).not.toContain('All providers');
  });

  it('says why the costs cannot be read', async () => {
    const { text } = await render(
      null,
      'Costs cover the whole installation, so only an administrator of the infrastructure can read them.',
    );
    expect(text).toContain('only an administrator');
  });
});
