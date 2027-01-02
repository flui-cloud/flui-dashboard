export interface AccountPreset {
  readonly id: string;
  readonly label: string;
  readonly baseUrl: string;
  /** Where its keys are made. */
  readonly keysAt?: string;
}

export const ACCOUNT_PRESETS: readonly AccountPreset[] = [
  {
    id: 'mistral',
    label: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    keysAt: 'https://console.mistral.ai/api-keys',
  },
  { id: 'custom', label: 'Custom', baseUrl: '' },
];
