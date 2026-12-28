import { PromotionPreviewDto } from '../../../core/api/model/promotionPreviewDto';
import { NotesShown, parted, shownOf } from '../../stacks/data/notes';

/** What releasing it puts at risk or leaves unchecked, a line each. The one place that words them. */
export function promotionWarnings(plan: PromotionPreviewDto, othersAreSaid: boolean): NotesShown {
  const { from, to, differences, alsoToRelease = [], warnings, noted } = plan;
  const missing = differences.variablesOnlyOnSource.length;
  const others = alsoToRelease.map(({ name }) => name).join(', ');
  const shown = shownOf(
    { notes: warnings, noted },
    {
      inView: {
        VARIABLES_MISSING: () =>
          `${to.name} goes without ${missing} ${missing === 1 ? 'variable' : 'variables'} of ${from.name}`,
        FAILED_THERE: () => `This version did not start correctly on ${from.name}`,
        SOME_SERVERS_CANNOT: () => 'Some of its servers cannot run it',
        RELEASE_IN_PROGRESS: () => 'It takes the place of a release in progress',
        REPLACED_ON_PUSH: () => 'The next push to its branch replaces this version',
        OTHERS_NOT_RELEASED: () => `Tried together, not released with it: ${others}`,
        OTHER_IMAGE_NAME: () => `${to.name} runs an image of another name now`,
        SAME_IMAGE: () => `${to.name} already runs this image`,
        DOWNLOAD_NOT_CHECKED: () => `Not checked: whether ${to.name} can download it`,
        SERVERS_NOT_COMPARED: () => 'Not checked: whether its servers can run it',
        PORT_UNKNOWN: () => 'Not checked: whether the port is the same',
      },
      closed: [],
      shown: othersAreSaid ? ['OTHERS_NOT_RELEASED'] : [],
    },
  );
  const unread = shown.unread.map((text) => {
    const { first, rest } = parted(text);
    return { code: 'unknown', title: first, says: rest ? [rest] : [] };
  });
  return { ...shown, inView: [...shown.inView, ...unread], unread: [] };
}
