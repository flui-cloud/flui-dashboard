import type { OriginalStoppedDto } from '../../../core/api/model/originalStoppedDto';
import { moment } from './instance-view';

export interface StoppedText {
  readonly title: string;
  readonly text: string;
  readonly more: string;
}

/** Past its time it may still be stopped: Flui says so until all of it runs again. */
export function stoppedText({ since, until }: OriginalStoppedDto): StoppedText {
  if (Date.parse(until) <= Date.now()) {
    return {
      title: 'The original may still be stopped',
      text: `It was to start again by ${moment(until)}. Look at its applications.`,
      more: `It has been stopped since ${moment(since)}. Flui goes on trying.`,
    };
  }
  return {
    title: 'The original is stopped for this copy',
    text: `It does not answer. It starts again by itself by ${moment(until)}.`,
    more: `It has been stopped since ${moment(since)}. It starts later if Flui itself stops meanwhile, or if an application that keeps files does not close, which is waited for up to an hour.`,
  };
}
