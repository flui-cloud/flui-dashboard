import { InjectionToken } from '@angular/core';

export const FROM_AGENT_QUERY_PARAM = 'from';
export const FROM_AGENT_VALUE = 'agent';
export const RETURN_TO_AGENT_DELAY_MS = 2500;

export type ReturnToAgentState = 'closing' | 'stays-open';

export const CLOSE_TAB = new InjectionToken<() => boolean>('closeTab', {
  providedIn: 'root',
  factory: () => () => {
    window.close();
    return window.closed;
  },
});
