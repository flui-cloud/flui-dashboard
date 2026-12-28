import { formatDate } from '@angular/common';

/** A moment as somebody would say it: today and yesterday by name. */
export function sayDay(at: string | number | Date, now = new Date()): string {
  const then = new Date(at);
  const days = Math.round((midnight(now) - midnight(then)) / 86_400_000);
  const time = formatDate(then, 'HH:mm', 'en-US');
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  return formatDate(then, then.getFullYear() === now.getFullYear() ? 'd MMM' : 'd MMM y', 'en-US');
}

function midnight(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function sayGigabytes(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  return gb < 0.095 ? `${Math.round(bytes / 1024 ** 2)} MB` : `${gb.toFixed(1)} GB`;
}

/** The name of a terminal or a folder, the way a person would write it. */
export function spoken(name: string): string {
  const words = name.replaceAll('-', ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
