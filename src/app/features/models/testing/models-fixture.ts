import type { ClusterModels, ModelAccess, ModelSource } from '../data/models.service';

export const mistral: ModelSource = {
  kind: 'provider',
  label: 'Mistral',
  country: 'FR',
  connectionId: 'conn-1',
  applicationId: null,
  models: ['mistral/large', 'mistral/small'],
  problem: null,
};

export const other: ModelSource = {
  ...mistral,
  label: 'Other account',
  country: null,
  connectionId: 'conn-2',
  models: ['other-account/large'],
};

export const ollama: ModelSource = {
  ...mistral,
  kind: 'application',
  label: 'Ollama',
  country: null,
  connectionId: null,
  applicationId: 'app-ollama',
  models: ['ollama/qwen3:4b'],
};

export const access = (over: Partial<ModelAccess> = {}): ModelAccess => ({
  applicationId: 'app-1',
  applicationName: 'customer-portal',
  models: ['mistral/large'],
  tokensPerMonth: 5_000_000,
  requestsPerMinute: null,
  variables: { address: 'OPENAI_BASE_URL', key: 'OPENAI_API_KEY', model: 'OPENAI_MODEL' },
  setIn: null,
  state: 'ready',
  reason: null,
  usedThisMonth: 1_240_000,
  monthEndsAt: '2027-02-01T00:00:00Z',
  ...over,
});

export const cluster = (over: Partial<ClusterModels> = {}): ClusterModels => ({
  gateway: 'running',
  sources: [ollama, mistral, other],
  withheld: [],
  applications: [access()],
  ...over,
});
