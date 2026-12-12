import { InstanceWithLabels } from '../../model/instance.models';
import { buildNodeRows } from './cluster-nodes-rows';

const node = (provider: string, nodeType: string): InstanceWithLabels =>
  ({
    id: `${provider}-${nodeType}`,
    name: `${provider}-${nodeType}`,
    provider,
    providerId: 'srv-1',
    status: 'running',
    ownership: 'self',
    metadata: { labels: { 'managed-by': 'flui-cloud', 'node-type': nodeType } },
  }) as unknown as InstanceWithLabels;

const menuOf = (provider: string, nodeType: string, isByos: boolean) =>
  buildNodeRows([node(provider, nodeType)], [], {
    canResize: false,
    isByos,
    minNodes: null,
  })[0].menu.map((item) => item.id);

describe('the actions on a node row', () => {
  it('opens the details of a server Flui bought', () => {
    expect(menuOf('hetzner', 'master', false)).toContain('details');
  });

  it('offers no details page for one of the person’s own servers, which has none', () => {
    expect(menuOf('byos', 'master', true)).not.toContain('details');
  });
});
