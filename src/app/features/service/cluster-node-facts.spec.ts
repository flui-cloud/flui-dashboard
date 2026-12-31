import { InstanceWithLabels } from '../model/instance.models';
import { withNodeFacts } from './cluster-node-facts';

const server = (status: string) =>
  ({ name: 'shop-worker-1', status }) as unknown as InstanceWithLabels;
const shown = (machine: string, node?: string) =>
  String(
    withNodeFacts([server(machine)], node ? [{ serverName: 'shop-worker-1', status: node }] : [])[0]
      .status,
  );

describe('withNodeFacts', () => {
  it('does not call a server running before it joined the cluster', () => {
    expect(shown('running', 'joining')).toBe('joining');
    expect(shown('running', 'error')).toBe('error');
    expect(shown('running', 'ready')).toBe('ready');
  });

  it('keeps what the provider says of a server that is off or unknown to the cluster', () => {
    expect(shown('off', 'ready')).toBe('off');
    expect(shown('running')).toBe('running');
  });

  it('adds the architecture without losing the one already there', () => {
    const [node] = withNodeFacts(
      [{ ...server('running'), architecture: 'arm' }],
      [{ serverName: 'shop-worker-1', status: 'ready' }],
    );
    expect(node.architecture).toBe('arm');
  });
});
