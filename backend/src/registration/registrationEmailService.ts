import { desc, eq } from 'drizzle-orm';
import { config } from '../config.js';
import { getDatabaseConfig } from '../db/config.js';
import { getDrizzleDb } from '../db/drizzle-db.js';
import type {
  RegistrationCommunicationDeliveryStatusSqlite,
  RegistrationCommunicationMessageTypeSqlite,
} from '../db/drizzle-schema.js';
import { sendEmail } from '../services/email.js';
import { registrationParentCopyEmail } from '../utils/memberParentEmail.js';
import { paymentDetailsUrl } from '../utils/paymentDetailsUrl.js';
import { ROSTER_PAYMENT_DUE_UPON_RECEIPT } from './registrationPaymentDeadline.js';

const REGISTRATION_RECEIPT_ORDER_STATUSES = new Set([
  'succeeded',
  'partially_refunded',
  'refunded',
  'pending_refund',
]);

export type RegistrationMessageType = RegistrationCommunicationMessageTypeSqlite;

export interface RegistrationReceiptLineItem {
  description: string;
  amountMinor: number;
}

/** Comma-separated teammate names for BYOT / play-in lines on confirmation emails. */
export function formatRegistrationTeammatesDisplay(input: {
  memberNames?: string[] | null;
  pendingNames?: string[] | null;
  legacyRosterText?: string | null;
}): string | null {
  const names = [
    ...(input.memberNames ?? []),
    ...(input.pendingNames ?? []),
  ]
    .map((name) => name.trim())
    .filter(Boolean);
  if (names.length > 0) {
    return names.join(', ');
  }
  const legacy = (input.legacyRosterText ?? '')
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  return legacy.length > 0 ? legacy.join(', ') : null;
}

export const REGISTRATION_PAYMENT_FINANCE_EMAIL = 'finance@trianglecurling.com';
export const REGISTRATION_MEMBERSHIP_EMAIL = 'membership@trianglecurling.com';
export const REGISTRATION_JUNIORS_EMAIL = 'juniors@trianglecurling.com';

type RegistrationContactType = 'payment' | 'membership' | 'juniors';

const REGISTRATION_CONTACT_LINES: Record<RegistrationContactType, { prompt: string; verb: string }> = {
  payment: {
    prompt: 'Do you have a question about your bill or think there may be a mistake?',
    verb: 'Please contact',
  },
  membership: {
    prompt: 'Questions about membership or league placements?',
    verb: 'Contact',
  },
  juniors: {
    prompt: 'Questions about junior curling?',
    verb: 'Contact',
  },
};

function registrationContactEmail(type: RegistrationContactType): string {
  switch (type) {
    case 'payment':
      return REGISTRATION_PAYMENT_FINANCE_EMAIL;
    case 'membership':
      return REGISTRATION_MEMBERSHIP_EMAIL;
    case 'juniors':
      return REGISTRATION_JUNIORS_EMAIL;
  }
}

function registrationContactLineText(type: RegistrationContactType): string {
  const line = REGISTRATION_CONTACT_LINES[type];
  return `${line.prompt} ${line.verb} ${registrationContactEmail(type)}.`;
}

function registrationContactLineHtml(type: RegistrationContactType): string {
  const email = registrationContactEmail(type);
  const line = REGISTRATION_CONTACT_LINES[type];
  return `<p>${line.prompt} ${line.verb} <a href="mailto:${email}">${email}</a>.</p>`;
}

function registrationContactHtml(types: RegistrationContactType[]): string {
  return types.map(registrationContactLineHtml).join('\n          ');
}

function registrationContactText(types: RegistrationContactType[]): string {
  return types.map(registrationContactLineText).join('\n');
}

function registrationManualUpdateContactTypes(paymentImpact?: string | null): RegistrationContactType[] {
  const normalized = paymentImpact?.trim().toLowerCase() ?? 'unchanged';
  if (normalized === 'unchanged' || normalized === 'payment amount unchanged.') {
    return ['membership'];
  }
  return ['payment', 'membership'];
}

export interface RegistrationEmailPayload {
  curlerName?: string | null;
  seasonName?: string | null;
  sessionName?: string | null;
  leagueName?: string | null;
  joinedWaitlists?: Array<{
    leagueName: string;
    priorityRank?: number | null;
    position?: number | null;
    waitlistSize?: number | null;
    dashboardUrl?: string | null;
  }> | null;
  priorityRank?: number | null;
  position?: number | null;
  waitlistSize?: number | null;
  updatedPosition?: number | null;
  declineCount?: number | null;
  amountDueMinor?: number | null;
  amountPaidMinor?: number | null;
  paymentUrl?: string | null;
  paymentLinkReuse?: boolean | null;
  dashboardUrl?: string | null;
  acceptUrl?: string | null;
  declineUrl?: string | null;
  deadlineText?: string | null;
  membershipLabel?: string | null;
  offerResponseSource?: 'explicit' | 'automatic' | string | null;
  isTemporarySabbaticalFill?: boolean | null;
  requestedAssistancePercent?: number | null;
  approvedAssistancePercent?: number | null;
  teammateText?: string | null;
  addedByName?: string | null;
  removedByName?: string | null;
  changedSummary?: string | null;
  paymentImpact?: string | null;
  deferralReasons?: string[] | null;
  summaryLines?: string[] | null;
  registrationDetailLines?: string[] | null;
  paidItems?: string[] | null;
  receiptLineItems?: RegistrationReceiptLineItem[] | null;
  receiptSubtotalMinor?: number | null;
  receiptDiscountMinor?: number | null;
  rosterLeagues?: Array<{
    leagueName: string;
    isTemporarySabbaticalFill?: boolean | null;
  }> | null;
  automaticSabbaticals?: Array<{
    sabbaticalLeagueName: string;
    temporaryFillLeagueNames?: string[] | null;
  }> | null;
  billingBalanceMinor?: number | null;
  paymentLinkPending?: boolean | null;
  paidAt?: string | null;
  paymentReference?: string | null;
  paymentDetailsUrl?: string | null;
  refundIssued?: boolean | null;
  refundSkipped?: boolean | null;
  amountRefundedMinor?: number | null;
  sabbaticalFeeStatus?: string | null;
  durationLimitWarning?: string | null;
}

export interface SendRegistrationEmailInput {
  messageType: RegistrationMessageType;
  recipientEmail: string;
  recipientName: string;
  recipientMemberId?: number | null;
  registrationId?: number | null;
  waitlistOfferId?: number | null;
  waitlistEntryId?: number | null;
  resendOfMessageId?: number | null;
  payload?: RegistrationEmailPayload;
}

export interface RegistrationEmailSummary {
  id: number;
  messageType: RegistrationMessageType;
  recipientEmail: string;
  subject: string;
  deliveryStatus: RegistrationCommunicationDeliveryStatusSqlite;
  sentAt: string | Date | null;
  createdAt: string | Date;
  errorDetail: string | null;
}

function frontendBaseUrl(): string {
  return config.frontendUrl.replace(/\/+$/, '');
}

function dbValue(value: unknown): never {
  return value as never;
}

function jsonStorageValue(value: unknown): unknown {
  return getDatabaseConfig()?.type === 'postgres' ? value : JSON.stringify(value);
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function money(minor?: number | null): string {
  if (typeof minor !== 'number' || !Number.isFinite(minor)) return 'Not available';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(minor / 100);
}

function listItems(items?: Array<string | null | undefined> | null): string {
  const normalized = (items ?? []).map((item) => item?.trim()).filter((item): item is string => Boolean(item));
  if (normalized.length === 0) return '<p>No itemized summary is available.</p>';
  return `<ul>${normalized.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
}

function textList(items?: Array<string | null | undefined> | null): string {
  const normalized = (items ?? []).map((item) => item?.trim()).filter((item): item is string => Boolean(item));
  return normalized.length > 0 ? normalized.map((item) => `- ${item}`).join('\n') : '- No itemized summary is available.';
}

function sessionLabel(payload: RegistrationEmailPayload): string {
  return [payload.seasonName, payload.sessionName].map((part) => part?.trim()).filter(Boolean).join(' / ') || 'the season';
}

const EMAIL_PRIMARY_BUTTON_STYLE =
  'display: inline-block; background-color: #01B9BC; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin-top: 10px;';

function emailPrimaryButtonHtml(href: string, label: string): string {
  return `<p>
      <a href="${escapeHtml(href)}"
         style="${EMAIL_PRIMARY_BUTTON_STYLE}">
        ${escapeHtml(label)}
      </a>
    </p>`;
}

function paymentLinkHtml(payload: RegistrationEmailPayload): string {
  return payload.paymentUrl
    ? `<p><a href="${escapeHtml(payload.paymentUrl)}">Complete your registration payment</a></p>`
    : '<p>No payment link is available yet.</p>';
}

function paymentDetailsLinkHtml(payload: RegistrationEmailPayload): string {
  return payload.paymentDetailsUrl
    ? `<p><a href="${escapeHtml(payload.paymentDetailsUrl)}">View payment details</a></p>`
    : '';
}

function actionLinksHtml(payload: RegistrationEmailPayload): string {
  const links = [
    payload.acceptUrl ? `<a href="${escapeHtml(payload.acceptUrl)}">Accept this offer</a>` : null,
    payload.declineUrl ? `<a href="${escapeHtml(payload.declineUrl)}">Decline this offer</a>` : null,
    payload.dashboardUrl ? `<a href="${escapeHtml(payload.dashboardUrl)}">View your registration status</a>` : null,
  ].filter(Boolean);
  return links.length > 0 ? `<p>${links.join(' &nbsp; ')}</p>` : '';
}

function receiptTableHtml(payload: RegistrationEmailPayload): string {
  const lineItems = payload.receiptLineItems ?? [];
  if (lineItems.length === 0) {
    return `<p><strong>Amount paid:</strong> ${money(payload.amountPaidMinor)}</p>`;
  }

  const rows = lineItems
    .map(
      (line) =>
        `<tr><td>${escapeHtml(line.description)}</td><td style="text-align:right; white-space:nowrap;">${money(line.amountMinor)}</td></tr>`
    )
    .join('');
  const footerRows = [
    typeof payload.receiptSubtotalMinor === 'number'
      ? `<tr><td>Subtotal</td><td style="text-align:right; white-space:nowrap;">${money(payload.receiptSubtotalMinor)}</td></tr>`
      : null,
    typeof payload.receiptDiscountMinor === 'number' && payload.receiptDiscountMinor > 0
      ? `<tr><td>Discounts</td><td style="text-align:right; white-space:nowrap;">${money(-payload.receiptDiscountMinor)}</td></tr>`
      : null,
    `<tr><td><strong>Total paid</strong></td><td style="text-align:right; white-space:nowrap;"><strong>${money(payload.amountPaidMinor)}</strong></td></tr>`,
  ].filter(Boolean);

  return `
    <table style="border-collapse:collapse; width:100%; max-width:36rem;">
      <thead>
        <tr>
          <th style="text-align:left; border-bottom:1px solid #d1d5db; padding:0.35rem 0;">Item</th>
          <th style="text-align:right; border-bottom:1px solid #d1d5db; padding:0.35rem 0;">Amount</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot>${footerRows.join('')}</tfoot>
    </table>
  `;
}

function joinLeagueNames(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

export function automaticSabbaticalExplanation(item: {
  sabbaticalLeagueName: string;
  temporaryFillLeagueNames?: string[] | null;
}): string {
  const sabbaticalName = item.sabbaticalLeagueName.trim() || 'that league';
  const fills = (item.temporaryFillLeagueNames ?? []).map((name) => name.trim()).filter(Boolean);
  if (fills.length === 0) {
    return `You did not request a sabbatical. Your guaranteed seat on ${sabbaticalName} was converted to a sabbatical so you could take a higher-priority temporary sabbatical-fill spot. This keeps your right to return to ${sabbaticalName} in a future session.`;
  }
  if (fills.length === 1) {
    return `You did not request a sabbatical. Because you received a higher-priority temporary sabbatical-fill spot on ${fills[0]}, your guaranteed seat on ${sabbaticalName} was converted to a sabbatical so you could take that temporary spot. This keeps your right to return to ${sabbaticalName} in a future session.`;
  }
  return `You did not request a sabbatical. Because you received higher-priority temporary sabbatical-fill spots on ${joinLeagueNames(fills)}, your guaranteed seat on ${sabbaticalName} was converted to a sabbatical so you could take those temporary spots. This keeps your right to return to ${sabbaticalName} in a future session.`;
}

function automaticSabbaticalHtml(items?: RegistrationEmailPayload['automaticSabbaticals']): string {
  const explanations = (items ?? []).map((item) => automaticSabbaticalExplanation(item)).filter(Boolean);
  if (explanations.length === 0) return '';
  return `
    <h3>Why you have a sabbatical</h3>
    ${explanations.map((text) => `<p>${escapeHtml(text)}</p>`).join('')}
  `;
}

function automaticSabbaticalText(items?: RegistrationEmailPayload['automaticSabbaticals']): string {
  const explanations = (items ?? []).map((item) => automaticSabbaticalExplanation(item)).filter(Boolean);
  if (explanations.length === 0) return '';
  return `Why you have a sabbatical\n${explanations.join('\n')}`;
}

function rosterMembershipConfirmationSentence(sessionName: string, membershipLabel?: string | null): string {
  const label = membershipLabel?.trim();
  if (label) return `This email confirms your ${label[0].toLowerCase()}${label.slice(1)} for ${sessionName}.`;
  return `This email confirms your ${sessionName} membership.`;
}

function rosterLeagueLabels(leagues?: RegistrationEmailPayload['rosterLeagues']): string[] {
  return (leagues ?? [])
    .map((league) => {
      const name = league.leagueName.trim();
      if (!name) return '';
      return league.isTemporarySabbaticalFill ? `${name}*` : name;
    })
    .filter(Boolean);
}

function billingBalanceLabel(balanceMinor?: number | null): string {
  if (typeof balanceMinor !== 'number' || !Number.isFinite(balanceMinor)) return 'Balance';
  if (balanceMinor > 0) return 'Balance due';
  if (balanceMinor < 0) return 'Credit';
  return 'Balance';
}

function billingSummaryTableHtml(payload: RegistrationEmailPayload): string {
  const lineItems = payload.receiptLineItems ?? [];
  const rows = lineItems
    .map(
      (line) =>
        `<tr><td>${escapeHtml(line.description)}</td><td style="text-align:right; white-space:nowrap;">${money(line.amountMinor)}</td></tr>`,
    )
    .join('');
  const footerRows = [
    typeof payload.receiptSubtotalMinor === 'number'
      ? `<tr><td>Subtotal</td><td style="text-align:right; white-space:nowrap;">${money(payload.receiptSubtotalMinor)}</td></tr>`
      : null,
    typeof payload.receiptDiscountMinor === 'number' && payload.receiptDiscountMinor > 0
      ? `<tr><td>Discounts</td><td style="text-align:right; white-space:nowrap;">${money(-payload.receiptDiscountMinor)}</td></tr>`
      : null,
    `<tr><td>Amount paid</td><td style="text-align:right; white-space:nowrap;">${money(payload.amountPaidMinor)}</td></tr>`,
    `<tr><td><strong>${escapeHtml(billingBalanceLabel(payload.billingBalanceMinor))}</strong></td><td style="text-align:right; white-space:nowrap;"><strong>${money(payload.billingBalanceMinor)}</strong></td></tr>`,
  ].filter(Boolean);
  const body = lineItems.length > 0 ? `<tbody>${rows}</tbody>` : '';

  return `
    <table style="border-collapse:collapse; width:100%; max-width:36rem;">
      <thead>
        <tr>
          <th style="text-align:left; border-bottom:1px solid #d1d5db; padding:0.35rem 0;">Item</th>
          <th style="text-align:right; border-bottom:1px solid #d1d5db; padding:0.35rem 0;">Amount</th>
        </tr>
      </thead>
      ${body}
      <tfoot>${footerRows.join('')}</tfoot>
    </table>
  `;
}

function billingSummaryTableText(payload: RegistrationEmailPayload): string {
  const lineItems = payload.receiptLineItems ?? [];
  const lines = lineItems.map((line) => `${line.description}: ${money(line.amountMinor)}`);
  if (typeof payload.receiptSubtotalMinor === 'number') {
    lines.push(`Subtotal: ${money(payload.receiptSubtotalMinor)}`);
  }
  if (typeof payload.receiptDiscountMinor === 'number' && payload.receiptDiscountMinor > 0) {
    lines.push(`Discounts: ${money(-payload.receiptDiscountMinor)}`);
  }
  lines.push(`Amount paid: ${money(payload.amountPaidMinor)}`);
  lines.push(`${billingBalanceLabel(payload.billingBalanceMinor)}: ${money(payload.billingBalanceMinor)}`);
  return lines.join('\n');
}

function paymentDueSentence(payload: RegistrationEmailPayload, options?: { omitUponReceipt?: boolean }): string | null {
  const deadlineText = payload.deadlineText?.trim();
  if (!deadlineText) return null;
  if (deadlineText === ROSTER_PAYMENT_DUE_UPON_RECEIPT) {
    return options?.omitUponReceipt ? null : 'Payment is due upon receipt';
  }
  return `Payment is due by ${deadlineText}`;
}

function paymentDueHtml(payload: RegistrationEmailPayload, options?: { omitUponReceipt?: boolean }): string {
  const deadlineText = payload.deadlineText?.trim();
  if (!deadlineText) return '';
  if (deadlineText === ROSTER_PAYMENT_DUE_UPON_RECEIPT) {
    return options?.omitUponReceipt ? '' : '<p>Payment is due upon receipt</p>';
  }
  return `<p>Payment is due by ${escapeHtml(deadlineText)}</p>`;
}

function rosterPaymentHtml(
  payload: RegistrationEmailPayload,
  options?: { omitUponReceipt?: boolean },
): string {
  const balance = payload.billingBalanceMinor ?? 0;
  if (balance > 0) {
    const dueHtml = paymentDueHtml(payload, options);
    if (payload.paymentUrl) {
      return `${emailPrimaryButtonHtml(payload.paymentUrl, 'Pay now')}${dueHtml}`;
    }
    if (payload.paymentLinkPending) {
      return `<p>Payment link will be created when this email is sent.</p>${dueHtml}`;
    }
    if (payload.paymentLinkReuse) {
      return `<p>Your existing payment link will be included when this reminder is sent.</p>${dueHtml}`;
    }
    return `<p>A payment link is not available yet.</p>${dueHtml}`;
  }
  if (balance < 0) {
    return '<p>A refund will be issued within 5–7 business days.</p>';
  }
  return '';
}

function rosterPaymentText(
  payload: RegistrationEmailPayload,
  options?: { omitUponReceipt?: boolean },
): string {
  const balance = payload.billingBalanceMinor ?? 0;
  if (balance > 0) {
    const due = paymentDueSentence(payload, options);
    const link = payload.paymentUrl
      ? `Pay now: ${payload.paymentUrl}`
      : payload.paymentLinkPending
        ? 'Payment link will be created when this email is sent.'
        : payload.paymentLinkReuse
          ? 'Your existing payment link will be included when this reminder is sent.'
          : 'A payment link is not available yet.';
    return due ? `${link}\n${due}` : link;
  }
  if (balance < 0) {
    return 'A refund will be issued within 5–7 business days.';
  }
  return '';
}

function receiptTableText(payload: RegistrationEmailPayload): string {
  const lineItems = payload.receiptLineItems ?? [];
  if (lineItems.length === 0) {
    return `Amount paid: ${money(payload.amountPaidMinor)}`;
  }

  const lines = lineItems.map((line) => `${line.description}: ${money(line.amountMinor)}`);
  if (typeof payload.receiptSubtotalMinor === 'number') {
    lines.push(`Subtotal: ${money(payload.receiptSubtotalMinor)}`);
  }
  if (typeof payload.receiptDiscountMinor === 'number' && payload.receiptDiscountMinor > 0) {
    lines.push(`Discounts: ${money(-payload.receiptDiscountMinor)}`);
  }
  lines.push(`Total paid: ${money(payload.amountPaidMinor)}`);
  return lines.join('\n');
}

function waitlistPriorityLabel(priorityRank?: number | null): string | null {
  return priorityRank != null && priorityRank > 0 ? `#${priorityRank} on your league priority list` : null;
}

function waitlistPositionLabel(position?: number | null, waitlistSize?: number | null): string {
  if (typeof position === 'number' && typeof waitlistSize === 'number' && waitlistSize > 0) {
    return `${position} of ${waitlistSize}`;
  }
  if (typeof position === 'number') return String(position);
  return 'Not available';
}

const DEFERRAL_REASON_LABELS: Record<string, string> = {
  waitlist_placement_pending:
    'One or more leagues on your list are not guaranteed yet, so payment waits until placement settles.',
  play_in_placement_pending:
    'Registrations for Tuesday League have deferred payment until team placement is finalized.',
  non_guaranteed_league_defers_payment:
    'One or more league choices is subject to availability, so payment waits until placement is confirmed.',
  return_subject_to_availability:
    'One or more league choices is subject to availability, so payment waits until placement is confirmed.',
  junior_financial_assistance_requires_review:
    'Junior Recreational financial assistance needs staff review.',
  staff_review_required: 'Staff review is required before payment can be finalized.',
  registration_has_pending_placement:
    'League placement is pending before payment can be finalized.',
};

export function formatRegistrationDeferralReason(reason: string): string {
  const trimmed = reason.trim();
  if (!trimmed) return '';
  const mapped = DEFERRAL_REASON_LABELS[trimmed];
  if (mapped) return mapped;
  if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(trimmed)) {
    return 'Payment timing depends on placement or staff review.';
  }
  return trimmed;
}

function formatRegistrationDeferralReasons(reasons?: Array<string | null | undefined> | null): string[] {
  return Array.from(
    new Set(
      (reasons ?? [])
        .map((reason) => (reason ? formatRegistrationDeferralReason(reason) : ''))
        .filter(Boolean),
    ),
  );
}

interface RenderedRegistrationEmail {
  subject: string;
  htmlBody: string;
  textBody: string;
}

export function renderRegistrationEmail(messageType: RegistrationMessageType, payload: RegistrationEmailPayload = {}): RenderedRegistrationEmail {
  const curlerName = payload.curlerName?.trim() || 'the curler';
  const leagueName = payload.leagueName?.trim() || 'the league';
  const season = sessionLabel(payload);
  const summaryHtml = listItems(payload.summaryLines);
  const summaryText = textList(payload.summaryLines);
  const registrationDetailsHtml = listItems(payload.registrationDetailLines ?? payload.summaryLines);
  const registrationDetailsText = textList(payload.registrationDetailLines ?? payload.summaryLines);
  const formattedDeferralReasons = formatRegistrationDeferralReasons(payload.deferralReasons);
  const deferralHtml = formattedDeferralReasons.length > 0 ? listItems(formattedDeferralReasons) : '';
  const deferralText = formattedDeferralReasons.length > 0 ? textList(formattedDeferralReasons) : '';
  const receiptHtml = receiptTableHtml(payload);
  const receiptText = receiptTableText(payload);
  const paymentAndMembershipContactHtml = registrationContactHtml(['payment', 'membership']);
  const paymentAndMembershipContactText = registrationContactText(['payment', 'membership']);
  const membershipContactHtml = registrationContactHtml(['membership']);
  const membershipContactText = registrationContactText(['membership']);
  const juniorsContactHtml = registrationContactHtml(['juniors']);
  const juniorsContactText = registrationContactText(['juniors']);
  const manualUpdateContactHtml = registrationContactHtml(registrationManualUpdateContactTypes(payload.paymentImpact));
  const manualUpdateContactText = registrationContactText(registrationManualUpdateContactTypes(payload.paymentImpact));
  const waitlistOfferAcceptedContactHtml = registrationContactHtml(payload.paymentUrl ? ['payment', 'membership'] : ['membership']);
  const waitlistOfferAcceptedContactText = registrationContactText(payload.paymentUrl ? ['payment', 'membership'] : ['membership']);
  const cancellationContactHtml = registrationContactHtml(payload.refundIssued === true ? ['payment', 'membership'] : ['membership']);
  const cancellationContactText = registrationContactText(payload.refundIssued === true ? ['payment', 'membership'] : ['membership']);

  switch (messageType) {
    case 'registration_submitted_immediate_payment':
      return {
        subject: 'Complete your registration payment',
        htmlBody: `
          <h2>Complete your registration payment</h2>
          <p>Hi ${escapeHtml(curlerName)},</p>
          <p>Your registration for ${escapeHtml(season)} has been submitted. You chose to pay later, so your registration is not fully confirmed until payment is complete.</p>
          ${summaryHtml}
          <p><strong>Amount due:</strong> ${money(payload.amountDueMinor)}</p>
          ${payload.deadlineText ? `<p><strong>Payment is due</strong> ${escapeHtml(payload.deadlineText)} to secure your league selections.</p>` : ''}
          ${paymentLinkHtml(payload)}
          ${payload.dashboardUrl ? `<p><a href="${escapeHtml(payload.dashboardUrl)}">View your registration</a></p>` : ''}
          ${paymentAndMembershipContactHtml}
        `,
        textBody: [
          'Complete your registration payment',
          '',
          `Registration for ${curlerName} (${season}) has been submitted. You chose to pay later, so your registration is not fully confirmed until payment is complete.`,
          '',
          summaryText,
          '',
          `Amount due: ${money(payload.amountDueMinor)}`,
          payload.deadlineText ? `Payment is due ${payload.deadlineText} to secure your league selections.` : null,
          `Payment link: ${payload.paymentUrl ?? 'Not available'}`,
          payload.dashboardUrl ? `View your registration: ${payload.dashboardUrl}` : null,
          '',
          paymentAndMembershipContactText,
        ].filter(Boolean).join('\n'),
      };
    case 'registration_submitted_deferred_payment':
      return {
        subject: 'Registration submitted - payment will come later',
        htmlBody: `
          <h2>Registration submitted</h2>
          <p>Hi ${escapeHtml(curlerName)},</p>
          <p>Your registration for ${escapeHtml(season)} has been submitted. You do not need to pay yet — some of your registration choices require placement or staff review first. We will email you when payment is ready.</p>
          ${summaryHtml}
          ${deferralHtml ? `<p><strong>Why payment is deferred:</strong></p>\n          ${deferralHtml}` : ''}
          ${payload.paymentUrl ? paymentLinkHtml(payload) : ''}
          ${payload.dashboardUrl ? emailPrimaryButtonHtml(payload.dashboardUrl, 'View your registration') : ''}
          ${membershipContactHtml}
        `,
        textBody: [
          'Registration submitted - payment will come later',
          '',
          `Hi ${curlerName},`,
          '',
          `Your registration for ${season} has been submitted. You do not need to pay yet — some of your registration choices require placement or staff review first. We will email you when payment is ready.`,
          '',
          summaryText,
          deferralText ? `\nWhy payment is deferred:\n${deferralText}` : null,
          payload.paymentUrl ? `\nPayment link: ${payload.paymentUrl}` : null,
          payload.dashboardUrl ? `\nView your registration: ${payload.dashboardUrl}` : null,
          '',
          membershipContactText,
        ].filter((part): part is string => part != null).join('\n'),
      };
    case 'registration_payment_received':
      return {
        subject: 'Registration payment received',
        htmlBody: `
          <h2>Registration payment received</h2>
          <p>Hi ${escapeHtml(curlerName)},</p>
          <p>We received your registration payment for ${escapeHtml(season)}. Your paid registration choices are confirmed below.</p>
          <h3>Registration details</h3>
          ${registrationDetailsHtml}
          <h3>Payment receipt</h3>
          ${receiptHtml}
          ${payload.paymentReference ? `<p><strong>Payment reference:</strong> ${escapeHtml(payload.paymentReference)}</p>` : ''}
          ${payload.paidAt ? `<p><strong>Paid on:</strong> ${escapeHtml(payload.paidAt)}</p>` : ''}
          ${paymentDetailsLinkHtml(payload)}
          <p>Pending waitlist, third-league interest, and other unpaid choices are not confirmed by this payment.</p>
          ${payload.dashboardUrl ? `<p><a href="${escapeHtml(payload.dashboardUrl)}">View your registration status</a></p>` : ''}
          ${paymentAndMembershipContactHtml}
        `,
        textBody: [
          'Registration payment received',
          '',
          `Hi ${curlerName},`,
          '',
          `We received your registration payment for ${season}. Your paid registration choices are confirmed below.`,
          '',
          'Registration details',
          registrationDetailsText,
          '',
          'Payment receipt',
          receiptText,
          payload.paymentReference ? `Payment reference: ${payload.paymentReference}` : null,
          payload.paidAt ? `Paid on: ${payload.paidAt}` : null,
          payload.paymentDetailsUrl ? `View payment details: ${payload.paymentDetailsUrl}` : null,
          '',
          'Pending waitlist, third-league interest, and other unpaid choices are not confirmed by this payment.',
          payload.dashboardUrl ? `View your registration status: ${payload.dashboardUrl}` : null,
          '',
          paymentAndMembershipContactText,
        ].filter(Boolean).join('\n'),
      };
    case 'social_membership_confirmation':
      return {
        subject: 'Social membership confirmed',
        htmlBody: `
          <h2>Social membership confirmed</h2>
          <p>Hi ${escapeHtml(curlerName)},</p>
          <p>Your social membership is active for ${escapeHtml(season)} after payment.</p>
          <p>Social membership does not include ice privileges. Social members are not eligible for league play or sparing unless they later upgrade to regular membership and purchase applicable ice privileges.</p>
          <p>Upgrading later requires paying the full regular membership price with no social membership credit and no discounts.</p>
          ${membershipContactHtml}
        `,
        textBody: `Social membership confirmed\n\nYour social membership is active for ${season} after payment. Social membership does not include ice privileges. Social members cannot play in leagues or spare unless they later upgrade to regular membership and purchase applicable ice privileges. Upgrading later requires paying the full regular membership price with no social membership credit and no discounts.\n\n${membershipContactText}`,
      };
    case 'waitlist_joined': {
      const joinedWaitlists =
        payload.joinedWaitlists && payload.joinedWaitlists.length > 0
          ? payload.joinedWaitlists
          : payload.leagueName
            ? [
                {
                  leagueName: payload.leagueName,
                  priorityRank: payload.priorityRank,
                  position: payload.position,
                  waitlistSize: payload.waitlistSize,
                  dashboardUrl: payload.dashboardUrl,
                },
              ]
            : [];
      if (joinedWaitlists.length > 1) {
        const waitlistCountLabel = `${joinedWaitlists.length} waitlists`;
        const itemLines = joinedWaitlists.map((item) => {
          const positionLabel = waitlistPositionLabel(item.position, item.waitlistSize);
          const preferenceLabel =
            item.priorityRank != null && item.priorityRank > 0 ? `preference #${item.priorityRank}` : null;
          const detail = [preferenceLabel, `position ${positionLabel}`].filter(Boolean).join(', ');
          return { name: item.leagueName, detail };
        });
        const listHtml = `<ul>${itemLines
          .map((item) => `<li><strong>${escapeHtml(item.name)}</strong> — ${escapeHtml(item.detail)}</li>`)
          .join('')}</ul>`;
        const listText = itemLines.map((item) => `- ${item.name} (${item.detail})`).join('\n');
        const viewWaitlistsHtml = payload.dashboardUrl
          ? `<p><a href="${escapeHtml(payload.dashboardUrl)}">View your waitlists</a></p>`
          : '';
        const viewWaitlistsText = payload.dashboardUrl ? `View your waitlists: ${payload.dashboardUrl}` : '';
        if (payload.addedByName) {
          const mistakeHtml = `<p>If you believe this was a mistake, please reach out to <strong>${escapeHtml(payload.addedByName)}</strong>.</p>`;
          const mistakeText = `If you believe this was a mistake, please reach out to ${payload.addedByName}.`;
          return {
            subject: `You were added to ${waitlistCountLabel}`,
            htmlBody: `
              <h2>You were added to ${escapeHtml(waitlistCountLabel)}</h2>
              <p><strong>${escapeHtml(payload.addedByName)}</strong> added you to these waitlists.</p>
              ${listHtml}
              ${viewWaitlistsHtml}
              ${mistakeHtml}
              ${membershipContactHtml}
            `,
            textBody: [
              `You were added to ${waitlistCountLabel}`,
              '',
              `${payload.addedByName} added you to these waitlists.`,
              listText,
              viewWaitlistsText,
              mistakeText,
              membershipContactText,
            ].filter(Boolean).join('\n'),
          };
        }
        return {
          subject: `You have joined ${waitlistCountLabel}`,
          htmlBody: `
            <h2>You have joined ${escapeHtml(waitlistCountLabel)}</h2>
            ${listHtml}
            ${viewWaitlistsHtml}
            ${membershipContactHtml}
          `,
          textBody: [
            `You have joined ${waitlistCountLabel}`,
            '',
            listText,
            viewWaitlistsText,
            membershipContactText,
          ].filter(Boolean).join('\n'),
        };
      }
      const priorityLabel = waitlistPriorityLabel(payload.priorityRank);
      const positionLabel = waitlistPositionLabel(payload.position, payload.waitlistSize);
      const priorityHtml = priorityLabel ? `<p><strong>Your priority:</strong> ${escapeHtml(priorityLabel)}</p>` : '';
      const priorityText = priorityLabel ? `Your priority: ${priorityLabel}` : '';
      const viewWaitlistHtml = payload.dashboardUrl
        ? `<p><a href="${escapeHtml(payload.dashboardUrl)}">View waitlist</a></p>`
        : '';
      const viewWaitlistText = payload.dashboardUrl ? `View waitlist: ${payload.dashboardUrl}` : '';
      if (payload.addedByName) {
        const mistakeHtml = `<p>If you believe this was a mistake, please reach out to <strong>${escapeHtml(payload.addedByName)}</strong>.</p>`;
        const mistakeText = `If you believe this was a mistake, please reach out to ${payload.addedByName}.`;
        return {
          subject: `You were added to the ${leagueName} waitlist`,
          htmlBody: `
            <h2>You were added to the ${escapeHtml(leagueName)} waitlist</h2>
            <p><strong>${escapeHtml(payload.addedByName)}</strong> added you to this waitlist.</p>
            ${priorityHtml}
            <p><strong>Current position:</strong> ${escapeHtml(positionLabel)}</p>
            ${viewWaitlistHtml}
            ${mistakeHtml}
            ${membershipContactHtml}
          `,
          textBody: [
            `You were added to the ${leagueName} waitlist`,
            '',
            `${payload.addedByName} added you to this waitlist.`,
            priorityText,
            `Current position: ${positionLabel}`,
            viewWaitlistText,
            mistakeText,
            membershipContactText,
          ].filter(Boolean).join('\n'),
        };
      }
      return {
        subject: `You have joined the ${leagueName} waitlist`,
        htmlBody: `
          <h2>You have joined the ${escapeHtml(leagueName)} waitlist</h2>
          ${priorityHtml}
          <p><strong>Current position:</strong> ${escapeHtml(positionLabel)}</p>
          ${viewWaitlistHtml}
          ${membershipContactHtml}
        `,
        textBody: [
          `You have joined the ${leagueName} waitlist`,
          '',
          priorityText,
          `Current position: ${positionLabel}`,
          viewWaitlistText,
          membershipContactText,
        ].filter(Boolean).join('\n'),
      };
    }
    case 'waitlist_removed_by_member': {
      const removedByHtml = payload.removedByName
        ? `<p><strong>${escapeHtml(payload.removedByName)}</strong> removed this waitlist entry.</p>`
        : '';
      const removedByText = payload.removedByName
        ? `${payload.removedByName} removed this waitlist entry.`
        : '';
      return {
        subject: `You have been removed from the ${leagueName} waitlist`,
        htmlBody: `
          <h2>You have been removed from the waitlist</h2>
          <p>You have been removed from the waitlist for <strong>${escapeHtml(leagueName)}</strong>.</p>
          ${removedByHtml}
          <p>Your previous waitlist position is no longer held.</p>
          ${membershipContactHtml}
        `,
        textBody: [
          `You have been removed from the ${leagueName} waitlist.`,
          removedByText,
          'Your previous waitlist position is no longer held.',
          membershipContactText,
        ]
          .filter(Boolean)
          .join('\n\n'),
      };
    }
    case 'waitlist_changed_by_staff':
      return {
        subject: `Your ${leagueName} waitlist status changed`,
        htmlBody: `
          <h2>Your waitlist status changed</h2>
          <p>Your waitlist entry for <strong>${escapeHtml(leagueName)}</strong> was updated.</p>
          <p>${escapeHtml(payload.changedSummary || 'Staff updated your waitlist entry.')}</p>
          <p>New position/status: ${escapeHtml(payload.updatedPosition ?? payload.position ?? 'See your account page for details')}</p>
          ${membershipContactHtml}
        `,
        textBody: `Your ${leagueName} waitlist status changed.\n\n${payload.changedSummary || 'Staff updated your waitlist entry.'}\nNew position/status: ${payload.updatedPosition ?? payload.position ?? 'See your account page for details'}\n\n${membershipContactText}`,
      };
    case 'waitlist_offer_permanent':
    case 'waitlist_offer_temporary_sabbatical_fill': {
      const temporary = messageType === 'waitlist_offer_temporary_sabbatical_fill' || payload.isTemporarySabbaticalFill;
      const temporaryText = temporary
        ? 'This is a temporary spot while another member is on sabbatical. The original member may return in a future session. Accepting this temporary spot does not remove you from the waitlist for a permanent spot. Declining counts under the normal decline rules.'
        : 'This is a permanent league spot offer.';
      return {
        subject: `${temporary ? 'Temporary league spot available' : 'League spot available'}: ${leagueName}`,
        htmlBody: `
          <h2>${temporary ? 'Temporary league spot available' : 'League spot available'}</h2>
          <p>Triangle Curling Club has an offer for you in <strong>${escapeHtml(leagueName)}</strong>.</p>
          <p>${escapeHtml(temporaryText)}</p>
          <p>If you do not accept this offer by the response deadline, we will treat it as declined. If payment is required after acceptance, staff will follow up with you.</p>
          ${payload.deadlineText ? `<p><strong>Respond by:</strong> ${escapeHtml(payload.deadlineText)}</p>` : ''}
          ${actionLinksHtml(payload)}
          ${membershipContactHtml}
        `,
        textBody: `${temporary ? 'Temporary league spot available' : 'League spot available'}: ${leagueName}\n\n${temporaryText}\n\nIf you do not accept this offer by the response deadline, we will treat it as declined. If payment is required after acceptance, staff will follow up with you.\n${payload.deadlineText ? `Respond by: ${payload.deadlineText}\n` : ''}${payload.acceptUrl ? `Accept: ${payload.acceptUrl}\n` : ''}${payload.declineUrl ? `Decline: ${payload.declineUrl}\n` : ''}\n${membershipContactText}`,
      };
    }
    case 'waitlist_offer_accepted':
      return {
        subject: `League offer accepted: ${leagueName}`,
        htmlBody: `
          <h2>League offer accepted</h2>
          <p>Your offer for <strong>${escapeHtml(leagueName)}</strong> has been accepted.</p>
          <p>Spot type: ${payload.isTemporarySabbaticalFill ? 'temporary sabbatical-fill' : 'permanent'}.</p>
          <p>${payload.paymentUrl ? 'Payment is ready now.' : 'If payment is required, staff will follow up.'}</p>
          ${payload.paymentUrl ? paymentLinkHtml(payload) : ''}
          ${waitlistOfferAcceptedContactHtml}
        `,
        textBody: `League offer accepted: ${leagueName}\n\nYour offer has been accepted.\nSpot type: ${payload.isTemporarySabbaticalFill ? 'temporary sabbatical-fill' : 'permanent'}.\n${payload.paymentUrl ? `Payment link: ${payload.paymentUrl}` : 'If payment is required, staff will follow up.'}\n\n${waitlistOfferAcceptedContactText}`,
      };
    case 'waitlist_offer_declined':
      return {
        subject: `League offer declined: ${leagueName}`,
        htmlBody: `
          <h2>League offer declined</h2>
          <p>Your offer for <strong>${escapeHtml(leagueName)}</strong> has been declined${payload.offerResponseSource === 'automatic' ? ' because the response deadline passed without an acceptance' : ''}.</p>
          <p>${(payload.declineCount ?? 0) >= 2 ? 'This was your second decline for this waitlist, so you have moved to the bottom of the waitlist.' : 'This was your first decline for this waitlist, so your position is retained.'}</p>
          <p>Updated position: ${payload.updatedPosition ?? payload.position ?? 'Not available'}</p>
          ${payload.dashboardUrl ? `<p><a href="${escapeHtml(payload.dashboardUrl)}">View waitlist status</a></p>` : ''}
          ${membershipContactHtml}
        `,
        textBody: `League offer declined: ${leagueName}\n\nYour offer has been declined${payload.offerResponseSource === 'automatic' ? ' because the response deadline passed without an acceptance' : ''}.\n${(payload.declineCount ?? 0) >= 2 ? 'This was your second decline, so you have moved to the bottom of the waitlist.' : 'This was your first decline, so your position is retained.'}\nUpdated position: ${payload.updatedPosition ?? payload.position ?? 'Not available'}\n${payload.dashboardUrl ? `View status: ${payload.dashboardUrl}\n` : ''}\n${membershipContactText}`,
      };
    case 'deferred_registration_payment_link':
      return {
        subject: 'Your registration payment is ready',
        htmlBody: `
          <h2>Your registration payment is ready</h2>
          <p>Hi ${escapeHtml(curlerName)},</p>
          <p>Your registration payment for ${escapeHtml(season)} is ready.</p>
          ${summaryHtml}
          <p><strong>Amount due:</strong> ${money(payload.amountDueMinor)}</p>
          ${payload.deadlineText ? `<p><strong>Payment is due</strong> ${escapeHtml(payload.deadlineText)} to secure your league selections.</p>` : ''}
          ${paymentLinkHtml(payload)}
          <p>Payment is required to complete registration.</p>
          ${paymentAndMembershipContactHtml}
        `,
        textBody: [
          'Your registration payment is ready',
          '',
          summaryText,
          '',
          `Amount due: ${money(payload.amountDueMinor)}`,
          payload.deadlineText ? `Payment is due ${payload.deadlineText} to secure your league selections.` : null,
          `Payment link: ${payload.paymentUrl ?? 'Not available'}`,
          'Payment is required to complete registration.',
          '',
          paymentAndMembershipContactText,
        ].filter(Boolean).join('\n'),
      };
    case 'junior_assistance_pending':
      return {
        subject: 'Junior Recreational assistance request received',
        htmlBody: `
          <h2>Junior Recreational assistance request received</h2>
          <p>We received the Junior Recreational assistance request for ${escapeHtml(curlerName)}.</p>
          <p><strong>Requested assistance:</strong> ${payload.requestedAssistancePercent ?? 'Not available'}%</p>
          <p>Payment is deferred while staff reviews the request. Staff will follow up with the final amount due.</p>
          ${juniorsContactHtml}
        `,
        textBody: `Junior Recreational assistance request received\n\nRequested assistance: ${payload.requestedAssistancePercent ?? 'Not available'}%\nPayment is deferred while staff reviews the request. Staff will follow up with the final amount due.\n\n${juniorsContactText}`,
      };
    case 'junior_assistance_decision':
      return {
        subject: 'Junior Recreational assistance request reviewed',
        htmlBody: `
          <h2>Junior Recreational assistance request reviewed</h2>
          <p>Staff has reviewed the assistance request for ${escapeHtml(curlerName)}.</p>
          <p><strong>Requested assistance:</strong> ${payload.requestedAssistancePercent ?? 'Not available'}%</p>
          <p><strong>Approved assistance:</strong> ${payload.approvedAssistancePercent ?? 0}%</p>
          <p>The invoice that includes this decision will be sent separately.</p>
          <p>If the approved amount creates a concern, please contact <a href="mailto:${REGISTRATION_JUNIORS_EMAIL}">${REGISTRATION_JUNIORS_EMAIL}</a>.</p>
          ${juniorsContactHtml}
        `,
        textBody: `Junior Recreational assistance request reviewed\n\nRequested assistance: ${payload.requestedAssistancePercent ?? 'Not available'}%\nApproved assistance: ${payload.approvedAssistancePercent ?? 0}%\nThe invoice that includes this decision will be sent separately.\nIf the approved amount creates a concern, contact ${REGISTRATION_JUNIORS_EMAIL}.\n\n${juniorsContactText}`,
      };
    case 'sabbatical_confirmation':
      return {
        subject: `Sabbatical confirmed for ${leagueName}`,
        htmlBody: `
          <h2>Sabbatical confirmed</h2>
          <p>Your sabbatical for <strong>${escapeHtml(leagueName)}</strong> in ${escapeHtml(season)} has been recorded.</p>
          <p>Sabbatical fee status: ${escapeHtml(payload.sabbaticalFeeStatus || 'See your dashboard')}.</p>
          <p>This preserves your right to return under the sabbatical rules. Sabbaticals are time-limited.</p>
          ${payload.durationLimitWarning ? `<p><strong>${escapeHtml(payload.durationLimitWarning)}</strong></p>` : ''}
          ${membershipContactHtml}
        `,
        textBody: `Sabbatical confirmed for ${leagueName}\n\nSabbatical fee status: ${payload.sabbaticalFeeStatus || 'See your dashboard'}.\nThis preserves your right to return under the sabbatical rules. Sabbaticals are time-limited.\n${payload.durationLimitWarning ?? ''}\n\n${membershipContactText}`.trim(),
      };
    case 'sabbatical_release':
      return {
        subject: `Your sabbatical spot for ${leagueName} has been released`,
        htmlBody: `
          <h2>Your sabbatical spot has been released</h2>
          <p>The protected sabbatical spot for <strong>${escapeHtml(leagueName)}</strong> has been released.</p>
          <p>Returning later requires joining the waitlist.</p>
          ${membershipContactHtml}
        `,
        textBody: `Your sabbatical spot for ${leagueName} has been released.\n\nReturning later requires joining the waitlist.\n\n${membershipContactText}`,
      };
    case 'byot_registration_confirmation':
      // Legacy template kept for resending historical messages. New registrations no
      // longer send this email; teammates appear on the main registration confirmation.
      return {
        subject: `Bring-your-own-team registration received: ${leagueName}`,
        htmlBody: `
          <h2>Bring-your-own-team registration received</h2>
          <p>Your bring-your-own-team request for <strong>${escapeHtml(leagueName)}</strong> has been submitted.</p>
          <p><strong>Submitted teammates:</strong> ${escapeHtml(payload.teammateText || 'Not provided')}</p>
          <p>Bring-your-own-team placement is coordinated by the league coordinator. You may be contacted if roster adjustments are needed.</p>
          ${membershipContactHtml}
        `,
        textBody: `Bring-your-own-team registration received: ${leagueName}\n\nSubmitted teammates: ${payload.teammateText || 'Not provided'}\nBring-your-own-team placement is coordinated by the league coordinator. You may be contacted if roster adjustments are needed.\n\n${membershipContactText}`,
      };
    case 'registration_manually_updated_by_staff':
      return {
        subject: 'Your registration has been updated',
        htmlBody: `
          <h2>Your registration has been updated</h2>
          <p>Staff updated the registration for ${escapeHtml(curlerName)}.</p>
          <p>${escapeHtml(payload.changedSummary || 'A registration detail was updated by staff.')}</p>
          <p>Payment status: ${escapeHtml(payload.paymentImpact || 'unchanged')}.</p>
          ${manualUpdateContactHtml}
        `,
        textBody: `Your registration has been updated\n\n${payload.changedSummary || 'A registration detail was updated by staff.'}\nPayment status: ${payload.paymentImpact || 'unchanged'}.\n\n${manualUpdateContactText}`,
      };
    case 'registration_cancelled_by_member': {
      const refundIssued = payload.refundIssued === true;
      const receiptLinkLabel = refundIssued ? 'View refund receipt' : 'View payment details';
      const receiptHtml = payload.paymentDetailsUrl
        ? `<p><a href="${escapeHtml(payload.paymentDetailsUrl)}">${receiptLinkLabel}</a></p>`
        : '';
      const receiptText = payload.paymentDetailsUrl
        ? `${receiptLinkLabel}: ${payload.paymentDetailsUrl}`
        : '';
      const refundSkipped = payload.refundSkipped === true;
      const refundHtml = refundIssued
        ? `
          <p><strong>Refund amount:</strong> ${money(payload.amountRefundedMinor)}</p>
          ${payload.paymentReference ? `<p><strong>Payment reference:</strong> ${escapeHtml(payload.paymentReference)}</p>` : ''}
          <p>A refund has been issued and should appear on your original payment method within a few business days.</p>
          ${receiptHtml}
        `
        : refundSkipped
          ? `<p>No refund was issued. The payment on file was left in place.</p>${receiptHtml}`
          : `<p>No refund was issued because no completed payment was on file for this registration.</p>${receiptHtml}`;
      const refundText = refundIssued
        ? `Refund amount: ${money(payload.amountRefundedMinor)}\n${payload.paymentReference ? `Payment reference: ${payload.paymentReference}\n` : ''}A refund has been issued and should appear on your original payment method within a few business days.${receiptText ? `\n${receiptText}` : ''}`
        : refundSkipped
          ? `No refund was issued. The payment on file was left in place.${receiptText ? `\n${receiptText}` : ''}`
          : `No refund was issued because no completed payment was on file for this registration.${receiptText ? `\n${receiptText}` : ''}`;
      return {
        subject: `Registration canceled for ${season}`,
        htmlBody: `
          <h2>Registration canceled</h2>
          <p>Hi ${escapeHtml(curlerName)},</p>
          <p>Your registration for ${escapeHtml(season)} has been canceled.</p>
          <p>You will not be placed into any leagues from this registration.</p>
          ${refundHtml}
          <p>If you still need to register, you may submit a new registration while priority registration is open.</p>
          ${payload.dashboardUrl ? `<p><a href="${escapeHtml(payload.dashboardUrl)}">View your dashboard</a></p>` : ''}
          ${cancellationContactHtml}
        `,
        textBody: `Registration canceled\n\nHi ${curlerName},\n\nYour registration for ${season} has been canceled.\nYou will not be placed into any leagues from this registration.\n\n${refundText}\n\nIf you still need to register, you may submit a new registration while priority registration is open.\n${payload.dashboardUrl ? `Dashboard: ${payload.dashboardUrl}\n` : ''}\n${cancellationContactText}`,
      };
    }
    case 'roster_confirmation': {
      const sessionName = payload.sessionName?.trim() || payload.seasonName?.trim() || 'the season';
      const leagueLabels = rosterLeagueLabels(payload.rosterLeagues);
      const hasLeagues = leagueLabels.length > 0;
      const subjectNoun = hasLeagues ? 'leagues' : 'membership';
      const membershipConfirmation = rosterMembershipConfirmationSentence(sessionName, payload.membershipLabel);
      const hasTemporaryFill = (payload.rosterLeagues ?? []).some((league) => league.isTemporarySabbaticalFill);
      const leagueHtml = hasLeagues ? listItems(leagueLabels) : '';
      const leagueText = hasLeagues ? textList(leagueLabels) : '';
      const footnoteHtml = hasTemporaryFill
        ? '<p>* Temporary sabbatical-fill spot. This league spot was available because someone is taking a sabbatical. It is not a permanent spot; the sabbatical holder maintains the right to return in a future session, but you receive a $20 discount for this league. You also keep your waitlist spot in this league in case a permanent spot opens in a future session.</p>'
        : '';
      const footnoteText = hasTemporaryFill
        ? '* Temporary sabbatical-fill spot. This league spot was available because someone is taking a sabbatical. It is not a permanent spot; the sabbatical holder maintains the right to return in a future session, but you receive a $20 discount for this league. You also keep your waitlist spot in this league in case a permanent spot opens in a future session.'
        : '';
      const billingHtml = billingSummaryTableHtml(payload);
      const billingText = billingSummaryTableText(payload);
      const paymentHtml = rosterPaymentHtml(payload);
      const paymentText = rosterPaymentText(payload);
      const automaticSabbaticalSectionHtml = automaticSabbaticalHtml(payload.automaticSabbaticals);
      const automaticSabbaticalSectionText = automaticSabbaticalText(payload.automaticSabbaticals);
      const contacts =
        (payload.billingBalanceMinor ?? 0) !== 0
          ? { html: paymentAndMembershipContactHtml, text: paymentAndMembershipContactText }
          : { html: membershipContactHtml, text: membershipContactText };
      const includePaymentLink = Boolean(payload.paymentUrl) || payload.paymentLinkPending === true;
      return {
        subject: includePaymentLink
          ? `Your ${sessionName} ${subjectNoun} and payment link`
          : `Your ${sessionName} ${subjectNoun}`,
        htmlBody: `
          <h2>Your ${escapeHtml(sessionName)} ${subjectNoun}</h2>
          <p>Hi ${escapeHtml(curlerName)},</p>
          ${
            hasLeagues
              ? `<p>You are on the roster for the following ${escapeHtml(sessionName)} leagues:</p>${leagueHtml}`
              : `<p>${escapeHtml(membershipConfirmation)}</p>`
          }
          ${footnoteHtml}
          ${automaticSabbaticalSectionHtml}
          <h3>Billing summary</h3>
          ${billingHtml}
          ${paymentHtml}
          ${payload.dashboardUrl ? `<p><a href="${escapeHtml(payload.dashboardUrl)}">View your registration status</a></p>` : ''}
          ${contacts.html}
        `,
        textBody: `Your ${sessionName} ${subjectNoun}\n\nHi ${curlerName},\n\n${
          hasLeagues
            ? `You are on the roster for the following ${sessionName} leagues:\n${leagueText}`
            : membershipConfirmation
        }\n${footnoteText ? `\n${footnoteText}\n` : ''}${automaticSabbaticalSectionText ? `\n${automaticSabbaticalSectionText}\n` : ''}\nBilling summary\n${billingText}\n${paymentText ? `\n${paymentText}\n` : ''}${payload.dashboardUrl ? `\nView your registration status: ${payload.dashboardUrl}\n` : ''}\n${contacts.text}`,
      };
    }
    case 'roster_payment_reminder': {
      const sessionName = payload.sessionName?.trim() || payload.seasonName?.trim() || 'the season';
      const leagueLabels = rosterLeagueLabels(payload.rosterLeagues);
      const hasLeagues = leagueLabels.length > 0;
      const subjectNoun = hasLeagues ? 'leagues' : 'membership';
      const billingHtml = billingSummaryTableHtml(payload);
      const billingText = billingSummaryTableText(payload);
      const paymentHtml = rosterPaymentHtml(payload, { omitUponReceipt: true });
      const paymentText = rosterPaymentText(payload, { omitUponReceipt: true });
      return {
        subject: `Past due: Payment reminder for your ${sessionName} ${subjectNoun}`,
        htmlBody: `
          <h2>Payment reminder</h2>
          <p>Hi ${escapeHtml(curlerName)},</p>
          <p>This is a reminder that payment is still due for your ${escapeHtml(sessionName)} ${escapeHtml(subjectNoun)}.</p>
          <h3>Billing summary</h3>
          ${billingHtml}
          ${paymentHtml}
          ${paymentAndMembershipContactHtml}
        `,
        textBody: `Payment reminder\n\nHi ${curlerName},\n\nThis is a reminder that payment is still due for your ${sessionName} ${subjectNoun}.\n\nBilling summary\n${billingText}\n${paymentText ? `\n${paymentText}\n` : ''}\n${paymentAndMembershipContactText}`,
      };
    }
    default: {
      const unsupported: never = messageType;
      throw new Error(`Unsupported registration email type: ${String(unsupported)}`);
    }
  }
}

async function loadRegistrationParentCopyEmail(input: {
  recipientEmail: string;
  recipientMemberId?: number | null;
  registrationId?: number | null;
}): Promise<string | null> {
  const { db, schema } = getDrizzleDb();
  let dateOfBirth: unknown = null;
  let memberGuardianEmail: string | null = null;
  let registrationGuardianEmail: string | null = null;
  let memberId = input.recipientMemberId ?? null;

  if (input.registrationId) {
    const [registration] = await db
      .select({
        guardianEmail: schema.curlingRegistrations.guardian_email,
        curlerMemberId: schema.curlingRegistrations.curler_member_id,
      })
      .from(schema.curlingRegistrations)
      .where(eq(schema.curlingRegistrations.id, input.registrationId))
      .limit(1);
    registrationGuardianEmail = registration?.guardianEmail ?? null;
    if (memberId == null) memberId = registration?.curlerMemberId ?? null;
  }

  if (memberId != null) {
    const [member] = await db
      .select({
        dateOfBirth: schema.members.date_of_birth,
        guardianEmail: schema.members.guardian_email,
      })
      .from(schema.members)
      .where(eq(schema.members.id, memberId))
      .limit(1);
    dateOfBirth = member?.dateOfBirth ?? null;
    memberGuardianEmail = member?.guardianEmail ?? null;
  }

  return registrationParentCopyEmail({
    memberEmail: input.recipientEmail,
    dateOfBirth,
    memberGuardianEmail,
    registrationGuardianEmail,
  });
}

function deliveryStatusFromResult(status: 'sent' | 'logged' | 'failed'): RegistrationCommunicationDeliveryStatusSqlite {
  if (status === 'sent') return 'sent';
  if (status === 'failed') return 'failed';
  return 'suppressed';
}

export async function sendRegistrationEmail(input: SendRegistrationEmailInput): Promise<RegistrationEmailSummary> {
  const rendered = renderRegistrationEmail(input.messageType, input.payload);
  const { db, schema } = getDrizzleDb();
  const [message] = await db
    .insert(schema.registrationOutboundMessages)
    .values({
      message_type: input.messageType,
      recipient_email: input.recipientEmail,
      recipient_member_id: input.recipientMemberId ?? null,
      registration_id: input.registrationId ?? null,
      waitlist_offer_id: input.waitlistOfferId ?? null,
      waitlist_entry_id: input.waitlistEntryId ?? null,
      resend_of_message_id: input.resendOfMessageId ?? null,
      subject: rendered.subject,
      html_body: rendered.htmlBody,
      text_body: rendered.textBody,
      payload_json: dbValue(jsonStorageValue(input.payload ?? {})),
      delivery_status: 'pending',
    })
    .returning();

  const { shouldHoldLeagueProcessingEmail, LEAGUE_PROCESSING_HOLD_REASON } = await import(
    './registrationLeagueProcessing.js'
  );
  if (await shouldHoldLeagueProcessingEmail(input.messageType)) {
    const [held] = await db
      .update(schema.registrationOutboundMessages)
      .set({
        delivery_status: 'suppressed',
        error_detail: LEAGUE_PROCESSING_HOLD_REASON,
        sent_at: null,
      })
      .where(eq(schema.registrationOutboundMessages.id, message.id))
      .returning();
    return mapMessageSummary(held);
  }

  let parentCopyEmail: string | null = null;
  try {
    parentCopyEmail = await loadRegistrationParentCopyEmail(input);
  } catch (error) {
    console.error('[Registration Email] Failed to resolve parent copy email:', error);
  }
  const result = await sendEmail({
    to: input.recipientEmail,
    cc: parentCopyEmail,
    recipientName: input.recipientName,
    subject: rendered.subject,
    htmlContent: rendered.htmlBody,
    textContent: rendered.textBody,
  });

  const deliveryStatus = deliveryStatusFromResult(result.status);
  const [updated] = await db
    .update(schema.registrationOutboundMessages)
    .set({
      delivery_status: deliveryStatus,
      error_detail: result.error ?? result.reason ?? null,
      sent_at: deliveryStatus === 'sent' ? dbValue(new Date()) : null,
    })
    .where(eq(schema.registrationOutboundMessages.id, message.id))
    .returning();

  return mapMessageSummary(updated);
}

function memberDisplayName(row: { name?: string | null; first_name?: string | null; last_name?: string | null; email?: string | null } | null | undefined): string {
  if (!row) return 'there';
  const parts = [row.first_name, row.last_name].map((part) => part?.trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : row.name?.trim() || row.email?.trim() || 'there';
}

export async function sendRegistrationCancelledByMemberEmail(input: {
  registrationId: number;
  refundIssued: boolean;
  refundSkipped?: boolean;
  amountRefundedMinor?: number | null;
  paymentReference?: string | null;
  paymentDetailsUrl?: string | null;
}): Promise<void> {
  try {
    const { db, schema } = getDrizzleDb();
    const [registration] = await db
      .select()
      .from(schema.curlingRegistrations)
      .where(eq(schema.curlingRegistrations.id, input.registrationId))
      .limit(1);
    if (!registration?.curler_member_id) return;

    const [curler] = await db
      .select()
      .from(schema.members)
      .where(eq(schema.members.id, registration.curler_member_id))
      .limit(1);
    if (!curler?.email) return;

    const [season] = await db
      .select()
      .from(schema.curlingSeasons)
      .where(eq(schema.curlingSeasons.id, registration.season_id))
      .limit(1);
    const [session] = await db
      .select()
      .from(schema.curlingSessions)
      .where(eq(schema.curlingSessions.id, registration.session_id))
      .limit(1);

    let resolvedPaymentDetailsUrl = input.paymentDetailsUrl?.trim() || null;
    if (!resolvedPaymentDetailsUrl) {
      const [invoice] = await db
        .select({ paymentOrderId: schema.registrationInvoices.payment_order_id })
        .from(schema.registrationInvoices)
        .where(eq(schema.registrationInvoices.registration_id, input.registrationId))
        .orderBy(desc(schema.registrationInvoices.updated_at), desc(schema.registrationInvoices.id))
        .limit(1);
      if (invoice?.paymentOrderId) {
        const [order] = await db
          .select({
            orderToken: schema.paymentOrders.order_token,
            status: schema.paymentOrders.status,
          })
          .from(schema.paymentOrders)
          .where(eq(schema.paymentOrders.id, invoice.paymentOrderId))
          .limit(1);
        if (order && REGISTRATION_RECEIPT_ORDER_STATUSES.has(order.status)) {
          resolvedPaymentDetailsUrl = paymentDetailsUrl(order.orderToken);
        }
      }
    }

    await sendRegistrationEmailForDashboard({
      messageType: 'registration_cancelled_by_member',
      recipientEmail: curler.email,
      recipientName: memberDisplayName(curler),
      recipientMemberId: curler.id,
      registrationId: input.registrationId,
      payload: {
        curlerName: memberDisplayName(curler),
        seasonName: season?.name ?? null,
        sessionName: session?.name ?? null,
        refundIssued: input.refundIssued,
        refundSkipped: input.refundSkipped === true,
        amountRefundedMinor: input.amountRefundedMinor ?? null,
        paymentReference: input.paymentReference ?? null,
        paymentDetailsUrl: resolvedPaymentDetailsUrl,
      },
    });
  } catch (error) {
    console.error('[Registration Email] Failed to send registration cancellation email:', error);
  }
}

export async function sendRegistrationEmailForDashboard(input: Omit<SendRegistrationEmailInput, 'payload'> & { payload?: RegistrationEmailPayload }): Promise<RegistrationEmailSummary> {
  let dashboardPath = '/dashboard';
  if (input.registrationId) {
    const { resolveRegistrationViewPath } = await import('./registrationMemberService.js');
    dashboardPath = await resolveRegistrationViewPath(input.registrationId, input.recipientMemberId);
  }
  return sendRegistrationEmail({
    ...input,
    payload: {
      dashboardUrl: `${frontendBaseUrl()}${dashboardPath}`,
      ...input.payload,
    },
  });
}

export async function resendRegistrationOutboundMessage(messageId: number): Promise<RegistrationEmailSummary> {
  const { db, schema } = getDrizzleDb();
  const [original] = await db
    .select()
    .from(schema.registrationOutboundMessages)
    .where(eq(schema.registrationOutboundMessages.id, messageId))
    .limit(1);
  if (!original) {
    throw new Error('Registration communication was not found.');
  }

  const [copy] = await db
    .insert(schema.registrationOutboundMessages)
    .values({
      message_type: original.message_type,
      recipient_email: original.recipient_email,
      recipient_member_id: original.recipient_member_id,
      registration_id: original.registration_id,
      waitlist_offer_id: original.waitlist_offer_id,
      waitlist_entry_id: original.waitlist_entry_id,
      resend_of_message_id: original.id,
      subject: original.subject,
      html_body: original.html_body,
      text_body: original.text_body,
      payload_json: original.payload_json,
      delivery_status: 'pending',
    })
    .returning();

  const { shouldHoldLeagueProcessingEmail, LEAGUE_PROCESSING_HOLD_REASON } = await import(
    './registrationLeagueProcessing.js'
  );
  if (await shouldHoldLeagueProcessingEmail(original.message_type)) {
    const [held] = await db
      .update(schema.registrationOutboundMessages)
      .set({
        delivery_status: 'suppressed',
        error_detail: LEAGUE_PROCESSING_HOLD_REASON,
        sent_at: null,
      })
      .where(eq(schema.registrationOutboundMessages.id, copy.id))
      .returning();
    return mapMessageSummary(held);
  }

  let parentCopyEmail: string | null = null;
  try {
    parentCopyEmail = await loadRegistrationParentCopyEmail({
      recipientEmail: original.recipient_email,
      recipientMemberId: original.recipient_member_id,
      registrationId: original.registration_id,
    });
  } catch (error) {
    console.error('[Registration Email] Failed to resolve parent copy email:', error);
  }
  const result = await sendEmail({
    to: original.recipient_email,
    cc: parentCopyEmail,
    recipientName: original.recipient_email,
    subject: original.subject,
    htmlContent: original.html_body,
    textContent: original.text_body,
  });
  const deliveryStatus = deliveryStatusFromResult(result.status);
  const [updated] = await db
    .update(schema.registrationOutboundMessages)
    .set({
      delivery_status: deliveryStatus,
      error_detail: result.error ?? result.reason ?? null,
      sent_at: deliveryStatus === 'sent' ? dbValue(new Date()) : null,
    })
    .where(eq(schema.registrationOutboundMessages.id, copy.id))
    .returning();
  return mapMessageSummary(updated);
}

export async function listRegistrationOutboundMessages(input: {
  registrationId?: number;
  waitlistOfferId?: number;
  limit?: number;
}): Promise<RegistrationEmailSummary[]> {
  const { db, schema } = getDrizzleDb();
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
  if (input.registrationId) {
    const rows = await db
      .select()
      .from(schema.registrationOutboundMessages)
      .where(eq(schema.registrationOutboundMessages.registration_id, input.registrationId))
      .orderBy(desc(schema.registrationOutboundMessages.created_at), desc(schema.registrationOutboundMessages.id))
      .limit(limit);
    return rows.map(mapMessageSummary);
  }
  if (input.waitlistOfferId) {
    const rows = await db
      .select()
      .from(schema.registrationOutboundMessages)
      .where(eq(schema.registrationOutboundMessages.waitlist_offer_id, input.waitlistOfferId))
      .orderBy(desc(schema.registrationOutboundMessages.created_at), desc(schema.registrationOutboundMessages.id))
      .limit(limit);
    return rows.map(mapMessageSummary);
  }
  const rows = await db
    .select()
    .from(schema.registrationOutboundMessages)
    .orderBy(desc(schema.registrationOutboundMessages.created_at), desc(schema.registrationOutboundMessages.id))
    .limit(limit);
  return rows.map(mapMessageSummary);
}

function mapMessageSummary(row: {
  id: number;
  message_type: RegistrationMessageType;
  recipient_email: string;
  subject: string;
  delivery_status: RegistrationCommunicationDeliveryStatusSqlite;
  sent_at?: string | Date | null;
  created_at: string | Date;
  error_detail?: string | null;
}): RegistrationEmailSummary {
  return {
    id: row.id,
    messageType: row.message_type,
    recipientEmail: row.recipient_email,
    subject: row.subject,
    deliveryStatus: row.delivery_status,
    sentAt: row.sent_at ?? null,
    createdAt: row.created_at,
    errorDetail: row.error_detail ?? null,
  };
}
