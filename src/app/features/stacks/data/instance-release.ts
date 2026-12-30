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

/** What was tried together with those chosen, and does not go with them. */
export function leftOutOf(chosen: readonly ComponentRelease[]): string[] {
  const together = new Set(chosen.map((release) => release.preview.to.id));
  const others = chosen.flatMap(({ preview }) => preview.alsoToRelease ?? []);
  const left = others.filter(({ applicationId }) => !together.has(applicationId));
  return [...new Set(left.map(({ name }) => name))];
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
    let error: string | null = stopped ? 'Not tried: the one before it did not start.' : null;
    if (!stopped) {
      try {
        await release(one);
      } catch (error_) {
        error = wording(error_);
        stopped = true;
      }
    }
    done.push({ component: one.component, error });
  }
  return done;
}
