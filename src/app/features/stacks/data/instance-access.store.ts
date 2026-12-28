import { Injectable, computed, signal } from '@angular/core';
import type { CreateStackInstanceDto } from '../../../core/api/model/createStackInstanceDto';
import type { InstancePlan } from './copies.service';
import { NetworkDraft, UNSAID, isUnfinished, networkOf } from './instance-network';

export type AccessRequest = Pick<CreateStackInstanceDto, 'network' | 'signIn'>;
type Answer = Pick<InstancePlan, 'network' | 'signIn' | 'closedNetwork'>;
export type ClosedBecause = NonNullable<InstancePlan['network']['closedBecause']>;

/** Why neither the network nor the sign-in is for anybody to choose. An older API only tells of a key. */
export const closedBecause = ({ network, closedNetwork }: Answer): ClosedBecause | null =>
  network?.closedBecause ?? (closedNetwork ? 'key' : null);

/**
 * What an instance is made with, as its plan shows it, so that nothing changed meanwhile comes in unseen.
 * A network nobody chose is not sent: once it is on record, the instance no longer closes by itself
 * when it is given code of a pull request.
 */
export function accessShown({ network, signIn }: Answer, isChosen: boolean): AccessRequest {
  if (!network) return {};
  const { mode, addresses } = network;
  return {
    ...(isChosen ? { network: mode === 'listed' ? { mode, addresses } : { mode } } : {}),
    signIn,
  };
}

export const ALWAYS_CLOSED: AccessRequest = { network: { mode: 'closed' }, signIn: true };

/** What an instance can reach and who opens it. What nobody chose is left for the API to say. */
@Injectable()
export class InstanceAccessDraft {
  readonly network = signal<NetworkDraft>(UNSAID);
  readonly opens = signal<boolean | null>(null);

  readonly unfinished = computed(() => isUnfinished(this.network()));

  request(): AccessRequest {
    const network = networkOf(this.network());
    const opens = this.opens();
    return { ...(network ? { network } : {}), ...(opens === null ? {} : { signIn: !opens }) };
  }
}
