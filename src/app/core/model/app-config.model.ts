export type CertificateMode = 'staging' | 'preflight' | 'production';

export interface AppConfig {
  apiBaseUrl: string;
  wsUrl: string;
  authMode: 'local' | 'oidc';
  oidcIssuer: string;
  oidcClientId: string;
  certificateMode: CertificateMode;
  /** Set by the Flui demo that runs on a person's computer: no server here is real. */
  simulation: boolean;
}
