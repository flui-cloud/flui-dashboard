import type { StorageBackendProvider } from '../../../model/backup.models';

const STORAGE_OF_PROVIDER: Record<string, StorageBackendProvider> = {
  hetzner: 'hetzner_object_storage',
  scaleway: 'scaleway_object_storage',
  ovh: 'ovh_object_storage',
};

/** Whether a destination sits at the provider of the cluster it would protect. */
export function atClusterProvider(
  clusterProvider: string | null | undefined,
  destinationProvider: StorageBackendProvider | null | undefined,
): boolean {
  const own = STORAGE_OF_PROVIDER[(clusterProvider ?? '').toLowerCase()];
  return !!own && own === destinationProvider;
}
