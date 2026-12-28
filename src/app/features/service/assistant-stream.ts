import { DASHBOARD_CONTRACT, DASHBOARD_CONTRACT_HEADER } from '../../core/utils/dashboard-contract';
import { AgentRequestDto } from '../../core/api/model/agentRequestDto';
import { AgentResult, AgentStreamEvent } from './assistant-chat.types';

/** The API refused the turn before anything was done. */
export class TurnRefusedError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** The answer itself says it failed. */
export class TurnFailedError extends Error {}

export interface StreamRequest {
  url: string;
  token: string | null;
  body: AgentRequestDto;
  signal: AbortSignal;
}

/**
 * One turn, as it is written. Any other error means the connection was lost,
 * which says nothing about the turn: Flui carries it on without the page.
 */
export async function streamTurn(
  request: StreamRequest,
  onEvent: (event: AgentStreamEvent) => void,
): Promise<AgentResult> {
  const { url, token, body, signal } = request;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      [DASHBOARD_CONTRACT_HEADER]: `${DASHBOARD_CONTRACT}`,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    credentials: 'include',
    signal,
  });
  if (res.status >= 400 && res.status < 500) throw await refusal(res);
  if (!res.ok || !res.body) throw new Error(`stream failed: ${res.status}`);

  const reader = res.body.getReader();
  try {
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) throw new Error('the stream closed before the answer was over');
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const event = parseFrame(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        if (event?.type === 'done') return event.result;
        if (event?.type === 'error') {
          throw new TurnFailedError(event.message ?? 'The answer was not finished.');
        }
        if (event) onEvent(event);
      }
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

async function refusal(res: Response): Promise<TurnRefusedError> {
  const body = (await res.json().catch(() => null)) as {
    message?: string | string[];
    code?: string;
  } | null;
  const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
  return new TurnRefusedError(message ?? 'Request failed', body?.code);
}

export function parseFrame(frame: string): AgentStreamEvent | null {
  const data = frame
    .split('\n')
    .filter((l) => l.startsWith('data:'))
    .map((l) => l.slice(5).trim())
    .join('\n');
  if (!data) return null;
  try {
    return JSON.parse(data) as AgentStreamEvent;
  } catch {
    return null;
  }
}
