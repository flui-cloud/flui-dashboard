const LOCAL_KEYS = ['flui_access_token', 'flui_refresh_token'];
const TAB_KEYS = [
  'access_token',
  'access_token_stored_at',
  'expires_at',
  'granted_scopes',
  'id_token',
  'id_token_claims_obj',
  'id_token_expires_at',
  'id_token_stored_at',
  'nonce',
  'PKCE_verifier',
  'refresh_token',
  'session_state',
];

/** Removes what earlier releases left where any script of the page could read it. */
export function forgetStoredTokens(): void {
  try {
    LOCAL_KEYS.forEach((key) => localStorage.removeItem(key));
    TAB_KEYS.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Without storage there is nothing to remove.
  }
}
