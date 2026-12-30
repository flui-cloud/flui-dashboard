/** What this browser remembers about being told: for whom, and how much. Never a credential. */
export interface ToldHere {
  user: string;
  /** The sign-in it was registered with; another one has to register again. */
  browser: string;
  everything?: boolean;
  /** Missing in what was kept before there was a choice: they were shown. */
  names?: boolean;
}

const KEY = 'flui:notifications';
const CHOSEN = 'flui:notifications-as';
const FORGET_WITHIN_MS = 1500;

export function toldHere(): ToldHere | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as ToldHere | null;
    return kept?.user && kept.browser ? kept : null;
  } catch {
    return null;
  }
}

export function rememberTold(told: ToldHere | null): void {
  try {
    if (told) {
      localStorage.setItem(KEY, JSON.stringify(told));
      const { user, everything, names } = told;
      localStorage.setItem(CHOSEN, JSON.stringify({ user, everything, names }));
    } else localStorage.removeItem(KEY);
  } catch {
    // Without storage this browser has to be asked again after the next sign-in.
  }
}

/** How this person wanted it here, kept while it is off: turning it on again must not show names. */
export function chosenHere(user: string): Pick<ToldHere, 'everything' | 'names'> | null {
  try {
    const kept = JSON.parse(localStorage.getItem(CHOSEN) ?? 'null') as ToldHere | null;
    return kept?.user === user ? kept : null;
  } catch {
    return null;
  }
}

/** The worker of this page, or null where there is none; `ready` alone would wait for ever. */
export async function workerHere(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration('/')) ?? null;
}

/**
 * Whoever signs in next on this browser is somebody else as far as anyone
 * knows: the address is given up and what is on the lock screen goes too.
 */
export async function forgetThisDevice(): Promise<void> {
  const told = toldHere();
  rememberTold(null);
  const work = (async () => {
    const worker = await workerHere();
    if (!worker) return;
    for (const notice of await worker.getNotifications()) notice.close();
    if (told) await (await worker.pushManager?.getSubscription())?.unsubscribe();
  })().catch(() => undefined);
  await Promise.race([work, new Promise((late) => setTimeout(late, FORGET_WITHIN_MS))]);
}
