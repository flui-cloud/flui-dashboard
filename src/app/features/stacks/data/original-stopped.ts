import type { OriginalStoppedDto } from '../../../core/api/model/originalStoppedDto';
import { moment } from './instance-view';

export interface StoppedText {
  readonly title: string;
  readonly text: string;
}

/** Past its time it may still be stopped: Flui says so until all of it runs again. */
export function stoppedText({ since, until }: OriginalStoppedDto): StoppedText {
  if (Date.parse(until) <= Date.now()) {
    return {
      title: 'The original may still be stopped',
      text: `It has been stopped since ${moment(since)}, and was to start again by ${moment(until)}. Flui goes on trying. Look at its applications.`,
    };
  }
  return {
    title: 'The original is stopped for this copy',
    text: `It has been stopped since ${moment(since)}, and does not answer. It starts again by itself by ${moment(until)}, or later if Flui itself stops meanwhile, or if an application that keeps files does not close, which is waited for up to an hour.`,
  };
}
