import { PaletteEntry } from '../../ui/frame/command-palette';

/** On a computer the search opens the code in place; on a phone this page has the steps. */
export const PHONE_LINK = '/get-app';

const ACCOUNT: PaletteEntry = {
  id: 'account',
  label: 'Account',
  group: 'You',
  link: '/account',
  icon: 'lucideUser',
  keywords: [
    'profile name password authenticator two-factor 2fa mfa passkey fingerprint face pin',
    'sessions browsers devices sign out notifications push alerts',
  ],
};

const EMAILS: PaletteEntry = {
  id: 'emails',
  label: 'Emails',
  group: 'You',
  link: '/account/emails',
  icon: 'lucideMail',
  keywords: ['email notifications alerts warnings turn off stop mute unsubscribe report'],
};

const PHONE: PaletteEntry = {
  id: 'on-your-phone',
  label: 'Flui on your phone',
  group: 'You',
  link: PHONE_LINK,
  icon: 'lucideSmartphone',
  keywords: [
    'mobile app qr code scan iphone ios ipad android tablet smartphone',
    'install download pwa home screen link notifications push',
  ],
};

/** What belongs to the person and has no place in the side menu, so only the search finds it. */
export function personalEntries(
  listed: readonly PaletteEntry[],
  visitor: boolean,
): readonly PaletteEntry[] {
  const account = listed.some((e) => e.link === ACCOUNT.link) ? [] : [ACCOUNT];
  return visitor ? account : [PHONE, EMAILS, ...account];
}
