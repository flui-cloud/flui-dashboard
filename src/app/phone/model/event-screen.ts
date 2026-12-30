import { EventWay, LogEvent, eventWay } from '../../features/model/log.models';
import { serverLink } from './condition';

/** Where an event leads on a phone: a server has a screen of its own there, not only its cluster. */
export function eventScreen(event: LogEvent): EventWay | null {
  const way = eventWay(event);
  const { source } = event;
  if (!way || source?.kind !== 'server' || !way.link.endsWith('/problems')) return way;
  return {
    ...way,
    link: `${serverLink({ clusterId: source.clusterId!, node: source.name })}/problems`,
  };
}
