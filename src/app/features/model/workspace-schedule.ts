/** The schedules a person picks without knowing cron; anything else is written by hand. */
export type Rhythm = 'daily' | 'weekdays' | 'weekly' | 'hourly' | 'custom';

export interface Schedule {
  readonly rhythm: Rhythm;
  /** HH:MM; for an hourly one only the minutes count. */
  readonly time: string;
  /** 0 is Sunday. */
  readonly day: number;
  readonly cron: string;
}

export const RHYTHMS: readonly { readonly name: Rhythm; readonly label: string }[] = [
  { name: 'daily', label: 'Every day' },
  { name: 'weekdays', label: 'Weekdays' },
  { name: 'weekly', label: 'Once a week' },
  { name: 'hourly', label: 'Every hour' },
  { name: 'custom', label: 'Custom' },
];

export const FIRST_SCHEDULE: Schedule = {
  rhythm: 'daily',
  time: '09:00',
  day: 1,
  cron: '0 9 * * *',
};

const pad = (n: string | number) => String(n).padStart(2, '0');

export function readSchedule(cron: string): Schedule {
  const plain = /^(\d{1,2}) (\d{1,2}|\*) \* \* (\*|1-5|[0-7])$/.exec(cron.trim());
  const custom: Schedule = { ...FIRST_SCHEDULE, rhythm: 'custom', cron };
  if (!plain) return custom;
  const [, minute, hour, days] = plain;
  if (hour === '*') {
    return days === '*' ? { ...custom, rhythm: 'hourly', time: `00:${pad(minute)}` } : custom;
  }
  const time = `${pad(hour)}:${pad(minute)}`;
  if (days === '*') return { ...custom, rhythm: 'daily', time };
  if (days === '1-5') return { ...custom, rhythm: 'weekdays', time };
  return { ...custom, rhythm: 'weekly', time, day: Number(days) % 7 };
}

export function writeSchedule({ rhythm, time, day, cron }: Schedule): string {
  const [hour, minute] = time.split(':').map(Number);
  switch (rhythm) {
    case 'daily':
      return `${minute} ${hour} * * *`;
    case 'weekdays':
      return `${minute} ${hour} * * 1-5`;
    case 'weekly':
      return `${minute} ${hour} * * ${day}`;
    case 'hourly':
      return `${minute} * * * *`;
    default:
      return cron.trim();
  }
}

const clock = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(at)
    .find((part) => part.type === 'timeZoneName')?.value;

/** Around a change of the clocks only the server says when a job runs next. */
export function clocksChangeBefore(at: Date, timeZone: string, now = new Date()): boolean {
  return clock(now, timeZone) !== clock(at, timeZone);
}
