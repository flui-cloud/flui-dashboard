import { formatMoney } from '../../../shared/utils/money';
import { CostScenarioKind, ScalingCost } from '../../model/scaling-group.models';

export interface CostRow {
  kind: CostScenarioKind;
  label: string;
  value: string;
}

/**
 * One row per scenario the API priced. A range where the machines on the list
 * cost different amounts; a dash where a figure cannot be priced.
 */
export function costRows(cost: ScalingCost | null | undefined): CostRow[] {
  return (cost?.scenarios ?? []).map((s) => ({
    kind: s.kind,
    label: s.label,
    value: range(s.lowEur, s.highEur, cost?.currency),
  }));
}

function range(low: number | null, high: number | null, currency?: string): string {
  if (low === null || high === null) return '— no hourly price';
  if (low === high) return `${formatMoney(low, currency)}/mo`;
  return `${formatMoney(low, currency)} – ${formatMoney(high, currency)}/mo`;
}
