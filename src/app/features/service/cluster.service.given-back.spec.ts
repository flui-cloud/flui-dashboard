import { givenBackNotice } from './cluster.service';

describe('the end of a deletion on the person’s own servers', () => {
  it('says the servers came back', () => {
    expect(
      givenBackNotice({
        message: 'Cluster deleted; your server is given back.',
        givenBack: [{ name: 'edge-master', outcome: 'given-back' }],
      }),
    ).toEqual({ message: 'Cluster deleted; your server is given back.', attention: false });
  });

  it('asks for attention when a server is left to give back by hand, or still refuses passwords', () => {
    expect(
      givenBackNotice({
        message: 'Cluster deleted. Give back by hand…',
        givenBack: [{ outcome: 'failed' }, { outcome: 'given-back' }],
      })?.attention,
    ).toBeTrue();
    expect(
      givenBackNotice({
        message: 'Cluster deleted; your server is given back. SSH there still refuses passwords…',
        givenBack: [{ outcome: 'given-back', passwordRuleKept: true }],
      })?.attention,
    ).toBeTrue();
  });

  it('asks for attention when something may have stayed at the provider', () => {
    expect(
      givenBackNotice({
        message: 'Cluster removed from Flui. Not confirmed gone at hetzner: server shop-master.',
        leftAtProvider: [{ kind: 'server', name: 'shop-master' }],
      })?.attention,
    ).toBeTrue();
    expect(givenBackNotice({ message: 'Done', leftAtProvider: [] })).toBeNull();
  });

  it('says nothing about any other deletion', () => {
    expect(givenBackNotice({ message: 'Cluster deleted successfully' })).toBeNull();
    expect(givenBackNotice(null)).toBeNull();
  });
});
