import type { WebhookEventType } from './webhookEvents.js';

export type SlackWebhookPayload = {
  text: string;
  blocks: Array<{
    type: 'section';
    text: {
      type: 'mrkdwn';
      text: string;
    };
  }>;
};

function asString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function escapeSlackMrkdwn(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatMoney(amountMinor: unknown, currency: unknown): string | null {
  const amount = typeof amountMinor === 'number' ? amountMinor : Number(amountMinor);
  if (!Number.isFinite(amount)) return null;
  const code = (asString(currency) ?? 'usd').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(amount / 100);
  } catch {
    return `${(amount / 100).toFixed(2)} ${code}`;
  }
}

function subjectTypeLabel(subjectType: string | null): string | null {
  switch (subjectType) {
    case 'donation':
      return 'Donation';
    case 'event_registration':
      return 'Event registration';
    case 'curling_registration':
      return 'Curling registration';
    case 'membership':
      return 'Membership';
    default:
      return subjectType;
  }
}

function pushLine(lines: string[], label: string, value: string | null | undefined): void {
  if (!value) return;
  lines.push(`*${label}:* ${escapeSlackMrkdwn(value)}`);
}

function paymentSubjectLines(subject: Record<string, unknown> | null): string[] {
  if (!subject) return [];
  const lines: string[] = [];
  pushLine(lines, 'Event', asString(subject.eventTitle));
  pushLine(lines, 'Registrant', asString(subject.registrantName));
  pushLine(lines, 'Email', asString(subject.registrantEmail));
  pushLine(lines, 'Donor', asString(subject.donorName));
  pushLine(lines, 'Donor email', asString(subject.donorEmail));
  pushLine(lines, 'Member', asString(subject.memberName));
  pushLine(lines, 'Season', asString(subject.seasonName));
  const start = asString(subject.eventStartDate);
  const end = asString(subject.eventEndDate);
  if (start && end && start !== end) {
    pushLine(lines, 'Dates', `${start} to ${end}`);
  } else {
    pushLine(lines, 'Date', start ?? end);
  }
  return lines;
}

function buildPaymentSlackText(
  eventType: 'payment.received' | 'payment.refunded',
  data: Record<string, unknown>,
): { text: string; lines: string[] } {
  const amount = formatMoney(
    eventType === 'payment.refunded' ? (data.refundAmountMinor ?? data.amountMinor) : data.amountMinor,
    data.currency,
  );
  const subject = asRecord(data.subject);
  const subjectLabel = subjectTypeLabel(asString(data.subjectType));
  const headline =
    eventType === 'payment.refunded'
      ? `Refund issued${amount ? `: ${amount}` : ''}`
      : `Payment received${amount ? `: ${amount}` : ''}`;

  const lines = [`*${escapeSlackMrkdwn(headline)}*`];
  pushLine(lines, 'Type', subjectLabel);
  lines.push(...paymentSubjectLines(subject));
  if (eventType === 'payment.refunded') {
    pushLine(lines, 'Original amount', formatMoney(data.amountMinor, data.currency));
  }
  pushLine(lines, 'Order', asString(data.orderId));

  const summaryParts = [headline];
  const subjectName =
    asString(subject?.eventTitle) ??
    asString(subject?.registrantName) ??
    asString(subject?.donorName) ??
    asString(subject?.memberName) ??
    subjectLabel;
  if (subjectName) summaryParts.push(subjectName);

  return { text: summaryParts.join(' · '), lines };
}

function buildEventRegistrationSlackText(data: Record<string, unknown>): { text: string; lines: string[] } {
  const eventTitle = asString(data.eventTitle) ?? 'Event';
  const registrantName = asString(data.registrantName);
  const amount = formatMoney(data.amountMinor, data.currency);
  const headline = `Event registration received: ${eventTitle}`;
  const lines = [`*${escapeSlackMrkdwn(headline)}*`];
  pushLine(lines, 'Registrant', registrantName);
  pushLine(lines, 'Email', asString(data.registrantEmail));
  pushLine(lines, 'Amount', amount);
  pushLine(lines, 'Event slug', asString(data.eventSlug));

  const summaryParts = [headline];
  if (registrantName) summaryParts.push(registrantName);
  if (amount) summaryParts.push(amount);
  return { text: summaryParts.join(' · '), lines };
}

function buildEventCreatedSlackText(data: Record<string, unknown>): { text: string; lines: string[] } {
  const eventTitle = asString(data.eventTitle) ?? 'Event';
  const createdByName = asString(data.createdByName);
  const headline = `Event created: ${eventTitle}`;
  const lines = [`*${escapeSlackMrkdwn(headline)}*`];
  pushLine(lines, 'Slug', asString(data.eventSlug));
  pushLine(lines, 'Created by', createdByName);
  pushLine(lines, 'Email', asString(data.createdByEmail));
  const start = asString(data.eventStartDate);
  const end = asString(data.eventEndDate);
  if (start && end && start !== end) {
    pushLine(lines, 'Dates', `${start} to ${end}`);
  } else {
    pushLine(lines, 'Date', start ?? end);
  }
  pushLine(lines, 'Registration start', asString(data.registrationStart));
  pushLine(lines, 'Registration cutoff', asString(data.registrationCutoff));
  pushLine(lines, 'Cancellation cutoff', asString(data.cancellationCutoff));
  if (typeof data.published === 'boolean') {
    pushLine(lines, 'Published', data.published ? 'Yes' : 'No');
  }
  pushLine(lines, 'Visibility', asString(data.visibility));
  pushLine(lines, 'Fee', formatMoney(data.feeMinor, data.currency));

  const summaryParts = [headline];
  if (createdByName) summaryParts.push(`created by ${createdByName}`);
  return { text: summaryParts.join(' · '), lines };
}

export function buildSlackWebhookPayload(
  eventType: WebhookEventType,
  data: Record<string, unknown>,
): SlackWebhookPayload {
  let formatted: { text: string; lines: string[] };
  switch (eventType) {
    case 'payment.received':
    case 'payment.refunded':
      formatted = buildPaymentSlackText(eventType, data);
      break;
    case 'event_registration.received':
      formatted = buildEventRegistrationSlackText(data);
      break;
    case 'event.created':
      formatted = buildEventCreatedSlackText(data);
      break;
    default:
      formatted = {
        text: `Broomstack webhook: ${eventType}`,
        lines: [`*Broomstack webhook:* ${escapeSlackMrkdwn(eventType)}`],
      };
  }

  return {
    text: formatted.text,
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: formatted.lines.join('\n'),
        },
      },
    ],
  };
}
