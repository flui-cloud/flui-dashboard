import catalogue from './try-catalogue.json';

/** The scenarios the demo opens, in the order they are offered. */
export const SHOWCASE_SCENARIOS = catalogue.scenarios.filter((scenario) =>
  scenario.modes.includes('showcase'),
);

/** Where a scenario opens in the demo that runs on a person's computer. */
export function simulatedPath(id: string | null): string | null {
  return catalogue.scenarios.find((scenario) => scenario.id === id)?.dockerPath ?? null;
}

/** Where a scenario opens in the demo; null for an id the catalogue does not list. */
export function scenarioPath(id: string | null): string | null {
  return SHOWCASE_SCENARIOS.find((scenario) => scenario.id === id)?.path ?? null;
}
