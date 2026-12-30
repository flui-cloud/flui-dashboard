import { PromotionPreviewDto } from '../../../core/api/model/promotionPreviewDto';
import { PromotionWarningCode } from '../../../core/api/model/promotionWarningCode';
import { promotionWarnings } from './promotion-warnings';

const app = (name: string) => ({ id: name, name, version: null });
const plan = (...codes: string[]): PromotionPreviewDto => ({
  possible: true,
  from: app('staging'),
  to: app('production'),
  refusals: [],
  confirmation: null,
  warnings: codes.map((code) => `${code} at length.`),
  noted: codes.map((code) => ({
    code: code as PromotionWarningCode,
    message: `${code} at length.`,
  })),
  keeps: [],
  differences: { variablesOnlyOnSource: ['A', 'B'], variablesOnlyHere: [], settings: [] },
  alsoToRelease: [{ fromApplicationId: 'x', applicationId: 'y', name: 'api' }],
});
const titles = (of: PromotionPreviewDto, othersAreSaid = false) =>
  promotionWarnings(of, othersAreSaid).inView.map(({ title }) => title);

describe('promotionWarnings', () => {
  it('has a line of ours for each', () => {
    for (const code of Object.values(PromotionWarningCode)) {
      const [title, ...more] = titles(plan(code));
      expect(more).toEqual([]);
      expect(title).withContext(code).not.toContain('at length');
      expect(promotionWarnings(plan(code), false).inView[0].says).toEqual([`${code} at length.`]);
    }
    expect(titles(plan('VARIABLES_MISSING', 'OTHERS_NOT_RELEASED'))).toEqual([
      'production goes without 2 variables of staging',
      'Tried together, not released with it: api',
    ]);
  });

  it('leaves out the others where the page says them, wherever that note comes', () => {
    expect(titles(plan('SAME_IMAGE', 'OTHERS_NOT_RELEASED'), true)).toEqual([
      'production already runs this image',
    ]);
  });

  it('shows by its first sentence what it does not know, or what has no code', () => {
    expect(titles(plan('BRAND_NEW'))).toEqual(['BRAND_NEW at length.']);
    const older = { ...plan(), warnings: ['It has no X. It is not copied.'] };
    delete (older as Partial<PromotionPreviewDto>).noted;
    expect(promotionWarnings(older, false).inView).toEqual([
      { code: 'unknown', title: 'It has no X.', says: ['It is not copied.'] },
    ]);
  });
});
