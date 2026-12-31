import { onOwnNetwork } from './own-network';

describe('onOwnNetwork', () => {
  it('recognises servers that only have an address inside', () => {
    expect(onOwnNetwork({ masterIpAddress: '10.77.0.50' })).toBeTrue();
    expect(onOwnNetwork({ masterIpAddress: '172.20.1.4' })).toBeTrue();
  });

  it('leaves the others with a network to attach', () => {
    expect(onOwnNetwork({ masterIpAddress: '88.0.0.1' })).toBeFalse();
    expect(onOwnNetwork({ masterIpAddress: '10.0.0.4', vnetId: 'v1' })).toBeFalse();
    expect(onOwnNetwork(null)).toBeFalse();
  });
});
