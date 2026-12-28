import { ConfirmOptions } from '../../../ui/overlays/confirm';
import {
  AgentProposal,
  EstimateFact,
  PROPOSAL_DECISION,
  ProposalDecision,
} from '../../model/agent-cycle.models';
import { requestInView } from './request-in-view';

export function riskOf(
  proposal: AgentProposal,
  decision: ProposalDecision,
  facts: readonly EstimateFact[],
): ConfirmOptions | null {
  const sentence = proposal.sentence.trim() || 'do what it asked';
  if (decision === PROPOSAL_DECISION.ALWAYS) {
    return {
      title: 'Allow this always?',
      body: `Your agent will be able to ${sentence} without asking, until you revoke it under Granted permanently.`,
      confirmLabel: 'Allow always',
    };
  }
  if (decision !== PROPOSAL_DECISION.ONCE) return null;
  const consequence = requestInView(proposal)
    .lines.map(({ says }) => says)
    .join('\n');
  if (proposal.confirmByName) {
    return {
      title: 'Allow this request?',
      body: consequence || 'This cannot be undone.',
      confirmLabel: 'Allow once',
      destructive: true,
      typeToConfirm: proposal.nameToType,
    };
  }
  const costs = facts.filter((fact) => fact.money).map((fact) => fact.value);
  if (!consequence && costs.length === 0) return null;
  const parts = [consequence, costs.length ? `Cost: ${costs.join(', ')}.` : null];
  return {
    title: 'Allow this request?',
    body: parts.filter(Boolean).join('\n'),
    confirmLabel: 'Allow once',
  };
}
