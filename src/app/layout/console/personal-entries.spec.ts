import { PaletteEntry, matches } from '../../ui/frame/command-palette';
import { PHONE_LINK, personalEntries } from './personal-entries';

describe('what the search knows of the person', () => {
  const found = (query: string) =>
    personalEntries([], false)
      .filter((e) => matches(e, query))
      .map((e) => e.link);

  it('leads to the phone by any of its names', () => {
    for (const word of ['mobile', 'QR code', 'phone', 'iPhone', 'android', 'app', 'install']) {
      expect(found(word)).withContext(word).toContain(PHONE_LINK);
    }
    expect(found('two-factor')).toEqual(['/account']);
    expect(found('unsubscribe')).toEqual(['/account/notifications']);
  });

  it('offers no phone to a visitor, and the account once', () => {
    expect(personalEntries([], true).map((e) => e.link)).toEqual(['/account']);
    const listed = [{ link: '/account' } as PaletteEntry];
    expect(personalEntries(listed, false).map((e) => e.link)).toEqual([
      PHONE_LINK,
      '/account/notifications',
    ]);
  });
});
