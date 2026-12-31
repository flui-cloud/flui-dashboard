import { offeredRegions } from './offered-regions';

describe('offeredRegions', () => {
  const all = [{ id: 'fra' }, { id: 'ams' }, { id: 'ewr' }];

  it('keeps the chosen ones, in the order of the provider', () => {
    expect(offeredRegions(all, ['ams', 'fra']).map((r) => r.id)).toEqual(['fra', 'ams']);
  });

  it('keeps every one when nothing was chosen, or nothing this provider has', () => {
    expect(offeredRegions(all, [])).toEqual(all);
    expect(offeredRegions(all, ['nbg1'])).toEqual(all);
  });
});
