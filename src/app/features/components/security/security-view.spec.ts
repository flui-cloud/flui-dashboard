import { exposureItem as item, nodeHygiene as node, securityOverview } from './security-fixtures';
import {
  exposureRows,
  fixLabel,
  findingsLabel,
  nodeRow,
  nodesToReboot,
  rebootCell,
  whereLabel,
} from './security-view';

describe('security view', () => {
  it('shows open and exploited images first and keeps the rest behind a button', () => {
    const rows = exposureRows(securityOverview());
    expect(rows.shown.map((i) => i.component)).toEqual(['grafana']);
    expect(rows.waiting.map((i) => i.component)).toEqual(['drbd']);
  });

  it('names who a fix waits on', () => {
    expect(fixLabel(item({ fix: 'platform-update', fixVersion: '0.16.0' }))).toBe('Flui 0.16.0');
    expect(fixLabel(item({ fix: 'flui' }))).toBe('Flui is preparing a fixed build');
    expect(fixLabel(item({ fix: 'upstream' }))).toBe('Waiting for a fixed build upstream');
    expect(fixLabel(item({ fix: 'none' }))).toBe('No fix published yet');
  });

  it('counts findings and places', () => {
    expect(findingsLabel(item({ exploited: 1, critical: 48 }))).toBe('1 exploited · 48 critical');
    expect(whereLabel(item({ clusters: ['a', 'b'] }), 2)).toBe('All clusters');
    expect(whereLabel(item({ clusters: ['a'] }), 2)).toBe('a');
  });

  it('never shows a node that has not reported as up to date', () => {
    expect(nodeRow(node({ securityUpdates: null })).updates).toEqual({
      tone: 'neutral',
      label: 'Not reported',
    });
    expect(nodeRow(node({ securityUpdates: false })).updates.tone).toBe('warning');
    expect(nodeRow(node({ k3sBehind: true })).k3sTone).toBe('warning');
  });

  it('draws a reboot its window will take as routine, and the others as warnings', () => {
    const window = '2026-12-09T22:00:00.000Z';
    expect(rebootCell(node({ rebootRequired: true, rebootAt: window }))).toEqual({
      tone: null,
      label: 'In the window of',
      at: window,
    });
    expect(rebootCell(node({ rebootRequired: true, rebootOverdue: true }))).toEqual({
      tone: 'warning',
      label: 'Pending, no window',
      at: null,
    });
    expect(
      rebootCell(
        node({
          rebootRequired: true,
          rebootOverdue: true,
          rebootAt: window,
          rebootPendingSince: '2026-11-20T00:00:00.000Z',
        }),
      ),
    ).toEqual({ tone: 'warning', label: 'Pending since', at: '2026-11-20T00:00:00.000Z' });
  });

  it('reads an overview without the blocks the caller may not see', () => {
    const o = securityOverview({ exposure: undefined, nodeHygiene: undefined });
    expect(exposureRows(o)).toEqual({ shown: [], waiting: [] });
    expect(nodesToReboot(o)).toBe(0);
  });
});
