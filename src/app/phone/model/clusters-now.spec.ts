import { ClusterInfo, ClusterStatus } from '../../features/model/cluster.models';
import { clustersNow } from './clusters-now';

const cluster = (name: string, status: ClusterStatus): ClusterInfo => ({ name, status });

describe('the clusters in one line', () => {
  const main = cluster('main', ClusterStatus.ACTIVE);

  it('counts them while all is well, one that is growing included', () => {
    expect(clustersNow([])).toBeNull();
    expect(clustersNow([main])).toEqual({ says: '1 cluster', well: true });
    expect(clustersNow([main, cluster('eu', ClusterStatus.SCALING)])).toEqual({
      says: '2 clusters',
      well: true,
    });
  });

  it('does not count old news when they could not be read', () => {
    expect(clustersNow([main], true)).toEqual({
      says: 'Flui cannot read the clusters right now',
      well: false,
    });
  });

  it('names the one that is wrong, and counts them when they are several', () => {
    const eu = cluster('eu', ClusterStatus.ERROR);
    expect(clustersNow([main, eu])).toEqual({ says: 'eu: error', well: false });
    expect(
      clustersNow([
        main,
        eu,
        cluster('us', ClusterStatus.STOPPED),
        cluster('ap', ClusterStatus.DELETION_FAILED),
      ]),
    ).toEqual({
      says: '2 clusters need a look',
      well: false,
    });
  });
});
