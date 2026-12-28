import type { InstanceDetail } from './copies.service';
import type { ComponentRelease } from './instance-releases.service';

/** Why the versions of an instance cannot be released at all. One component more is said by its preview. */
export function releaseHeld({ state, stackId, origin, versions }: InstanceDetail): string | null {
  if (!stackId) return 'The stack it came from is gone';
  const ofPullRequests = versions.length
    ? versions.every(({ from }) => from === 'pull_request')
    : !!origin.pullRequest;
  if (ofPullRequests) {
    return 'Built for a pull request: merge it, then try and release its branch';
  }
  return state === 'ready' || state === 'asleep' ? null : 'Once it is ready';
}

/** The first warning names the ones left behind: it does not hold when all of them go together. */
export function warningsAmong(
  { preview }: ComponentRelease,
  chosen: readonly ComponentRelease[],
): readonly string[] {
  const { alsoToRelease = [], warnings } = preview;
  const together = new Set(chosen.map((release) => release.preview.to.id));
  const all = alsoToRelease.every(({ applicationId }) => together.has(applicationId));
  return alsoToRelease.length && all ? warnings.slice(1) : warnings;
}

export interface ReleaseOutcome {
  readonly component: string;
  /** Null when it started. */
  readonly error: string | null;
}

/** One after the other, up to the first that is refused: the rest is left as it is, and said. */
export async function releaseEach(
  releases: readonly ComponentRelease[],
  release: (one: ComponentRelease) => Promise<void>,
  wording: (error: unknown) => string,
): Promise<ReleaseOutcome[]> {
  const done: ReleaseOutcome[] = [];
  let stopped = false;
  for (const one of releases) {
    let error: string | null = stopped
      ? 'Not asked for, as the one before it did not start.'
      : null;
    if (!stopped) {
      try {
        await release(one);
      } catch (thrown) {
        error = wording(thrown);
        stopped = true;
      }
    }
    done.push({ component: one.component, error });
  }
  return done;
}
