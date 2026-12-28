import { InboxItemDto } from '../../core/api/model/inboxItemDto';
import { StatusTone } from '../../ui/primitives/status';

export interface InboxItemStatus {
  readonly tone: StatusTone;
  readonly label: string;
}

const STATUS: Record<InboxItemDto.StateEnum, InboxItemStatus> = {
  waiting: { tone: 'warning', label: 'Needs your answer' },
  expired: { tone: 'neutral', label: 'Expired' },
  running: { tone: 'progress', label: 'Under way' },
  attention: { tone: 'warning', label: 'Needs a look' },
  done: { tone: 'success', label: 'Done' },
  failed: { tone: 'error', label: 'Failed' },
  closed: { tone: 'neutral', label: 'Closed' },
  info: { tone: 'neutral', label: 'Info' },
};

const TONE: Record<InboxItemDto.ToneEnum, StatusTone> = {
  info: 'neutral',
  success: 'success',
  warning: 'warning',
  error: 'error',
};

export function statusOf(item: Pick<InboxItemDto, 'state' | 'tone'>): InboxItemStatus {
  const status = STATUS[item.state];
  if (item.state !== 'info' && item.state !== 'attention') return status;
  return { ...status, tone: TONE[item.tone] };
}
