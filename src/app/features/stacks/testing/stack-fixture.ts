import type { StackDetail } from '../data/stacks.service';
import { AppGroupView, Application } from '../../model/application.models';

export const testApp = (id: string, over: Partial<Application> = {}): Application =>
  ({
    id,
    name: id,
    slug: id,
    kind: 'APPLICATION',
    category: 'user',
    clusterId: 'c1',
    projectId: 'p1',
    status: 'running',
    createdAt: '2026-12-01T10:00:00Z',
    ...over,
  }) as Application;

export const testGroup = (apps: Application[], over: Partial<AppGroupView> = {}): AppGroupView => ({
  id: apps[0].id,
  type: 'standalone' as AppGroupView['type'],
  name: apps[0].name,
  status: apps[0].status,
  category: apps[0].category,
  clusterId: apps[0].clusterId,
  projectId: apps[0].projectId,
  createdAt: apps[0].createdAt,
  components: apps,
  ...over,
});

export const testStack = (over: Partial<StackDetail> = {}): StackDetail => ({
  id: 's1',
  saved: true,
  projectId: 'p1',
  clusterId: 'c1',
  name: 'Shop',
  slug: 'shop',
  origin: 'manual' as StackDetail['origin'],
  partial: false,
  cloning: null,
  copiedData: null,
  instanceDefaults: null,
  createdAt: null,
  updatedAt: null,
  notices: [],
  sharedDependencies: [],
  components: [
    {
      name: 'api',
      catalogInstallId: null,
      catalogInstallName: null,
      catalogInstallUrl: null,
      applications: [
        { id: 'api', name: 'shop-api', slug: 'api', componentName: 'api', status: 'running' },
      ],
    },
    {
      name: 'photos',
      catalogInstallId: 'i1',
      catalogInstallName: 'Photos',
      catalogInstallUrl: null,
      applications: [
        { id: 'web', name: 'web', slug: 'web', componentName: 'web', status: 'running' },
        { id: 'db', name: 'db', slug: 'db', componentName: 'db', status: 'failed' },
      ],
    },
  ],
  ...over,
});
