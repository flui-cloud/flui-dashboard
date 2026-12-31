export interface NetworkPlace {
  id: string;
  name: string;
  provider: string;
  region: string;
  running: boolean;
  reachable: boolean;
}

export interface NetworkLink {
  id: string;
  from: string;
  to: string;
}

export interface NetworkLiveState {
  until: string | null;
  /** From now: the clock of this computer may be wrong. */
  leftMs: number;
  askAgainInMs: number | null;
  notMeasuring: string[];
}

export interface NetworkSpeed {
  places: NetworkPlace[];
  links: NetworkLink[];
  left: number;
  live: NetworkLiveState;
}

export interface LiveSample {
  link: string;
  at: string;
  ms: number | null;
}

export interface PastSample extends LiveSample {
  spread: number | null;
  sent: number;
  lost: number;
}

export interface SpeedTest {
  id: string;
  link: string;
  startedAt: string;
  /** Null while it runs. */
  endedAt: string | null;
  /** Megabits a second from the first place of the link to the second. */
  forth: number | null;
  back: number | null;
  problem: string | null;
}

export interface SpeedTests {
  running: SpeedTest | null;
  last: SpeedTest[];
  leftToday: number;
  waitMs: number;
}
