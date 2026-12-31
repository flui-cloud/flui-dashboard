const PRIVATE_IPV4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/** Servers made inside the person's own network: they reach each other there, with nothing to attach. */
export function onOwnNetwork(
  cluster: { vnetId?: string; masterIpAddress?: string } | null | undefined,
): boolean {
  return !!cluster && !cluster.vnetId && PRIVATE_IPV4.test(cluster.masterIpAddress ?? '');
}
