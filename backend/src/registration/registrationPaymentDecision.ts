import { createDecision, type BusinessDecision, type RegistrationReasonCode } from './registrationDecisionTypes.js';
import type { RegistrationFeePreview } from './registrationFeeCalculator.js';
import { evaluateLeaguePriorities, leaguePlacementDeferralReasons, type PriorityValidationResult } from './leaguePriorityEvaluation.js';
import type { RegistrationContext } from './registrationContext.js';

export type RegistrationPaymentOutcome = 'immediate_payment' | 'deferred_payment' | 'no_payment_required';

export type RegistrationPaymentDecision = BusinessDecision<RegistrationPaymentOutcome> & {
  outcome: RegistrationPaymentOutcome;
  deferralReasons: RegistrationReasonCode[];
  createStripeCheckoutNow: boolean;
  paymentLinkMayBeGeneratedLater: boolean;
  totalDueMinor: number;
  /**
   * Quoted range for a deferred registration. Equal to `totalDueMinor` on both
   * ends when unresolved leftovers cannot change the amount due.
   */
  estimatedMinimumDueMinor: number;
  estimatedMaximumDueMinor: number;
};

/**
 * Unresolved waitlists, incomplete rosters, play-in entries, and
 * subject-to-availability leftovers. Payment waits on standard leftovers only
 * when they can still change the quoted total, while any active play-in league
 * entry always defers payment until placement settles.
 */
function leagueDeferralReasons(
  context: RegistrationContext,
  amountDueIsSettled: boolean,
): RegistrationReasonCode[] {
  const evaluation = evaluateLeaguePriorities(context);
  if (amountDueIsSettled) {
    const hasPlayInEntry = evaluation.entries.some(
      (entry) => entry.isPlayInBased && entry.label !== 'superfluous',
    );
    return hasPlayInEntry ? ['play_in_placement_pending'] : [];
  }
  return leaguePlacementDeferralReasons(evaluation);
}

function assistanceDeferralReasons(context: RegistrationContext): RegistrationReasonCode[] {
  if (
    context.membershipOption === 'junior_recreational' &&
    context.juniorAssistance?.requestedPercent &&
    context.juniorAssistance.status !== 'approved' &&
    context.juniorAssistance.status !== 'partially_approved'
  ) {
    return ['junior_financial_assistance_requires_review', 'staff_review_required'];
  }
  return [];
}

export function decideRegistrationPayment(input: {
  context: RegistrationContext;
  feePreview: RegistrationFeePreview;
  priorityValidation?: PriorityValidationResult;
  /**
   * Set once every placement has resolved, so pending leagues no longer defer
   * the bill and the remaining balance can be collected.
   */
  placementSettled?: boolean;
}): RegistrationPaymentDecision {
  const staffReviewReasons = input.priorityValidation?.requiresStaffReview ? ['staff_review_required' as const] : [];
  const totalDueMinor = input.feePreview.totalDueMinor;
  const estimatedMaximumDueMinor = Math.max(totalDueMinor, input.feePreview.estimatedMaximumTotalDueMinor);
  // Quoted floor, not a membership-only placeholder. Unconfirmed leftover
  // leagues still defer when they can change this range.
  const amountDueIsSettled = estimatedMaximumDueMinor <= totalDueMinor;
  const deferralReasons = Array.from(
    new Set([
      ...(input.placementSettled ? [] : leagueDeferralReasons(input.context, amountDueIsSettled)),
      ...assistanceDeferralReasons(input.context),
      ...staffReviewReasons,
    ]),
  );

  const hasCharge = totalDueMinor > 0 || estimatedMaximumDueMinor > 0;
  const outcome: RegistrationPaymentOutcome = !hasCharge
    ? 'no_payment_required'
    : deferralReasons.length > 0
      ? 'deferred_payment'
      : 'immediate_payment';

  const decision = createDecision({
    status: outcome,
    allowed: true,
    reasonCodes:
      outcome === 'deferred_payment'
        ? deferralReasons
        : outcome === 'no_payment_required'
          ? ['no_payment_due']
          : ['all_items_guaranteed'],
    messages: [
      outcome === 'deferred_payment'
        ? 'Payment is deferred because registration includes pending placement or staff review.'
        : outcome === 'no_payment_required'
          ? 'No payment is required now.'
          : 'Payment can be collected immediately.',
    ],
    requiresStaffReview: deferralReasons.includes('staff_review_required'),
  });

  return {
    ...decision,
    outcome,
    deferralReasons,
    createStripeCheckoutNow: outcome === 'immediate_payment',
    paymentLinkMayBeGeneratedLater: outcome === 'deferred_payment',
    totalDueMinor,
    estimatedMinimumDueMinor: totalDueMinor,
    estimatedMaximumDueMinor,
  };
}
