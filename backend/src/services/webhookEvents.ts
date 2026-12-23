export type WebhookEventType =
  | 'payment.received'
  | 'payment.refunded'
  | 'event_registration.received'
  | 'event.created';

export type WebhookPayloadFormat = 'json' | 'slack';

export const WEBHOOK_PAYLOAD_FORMATS: WebhookPayloadFormat[] = ['json', 'slack'];

export type WebhookEventRegistryEntry = {
  eventType: WebhookEventType;
  label: string;
  description: string;
  templateVariables: string[];
};

export const WEBHOOK_EVENT_REGISTRY: WebhookEventRegistryEntry[] = [
  {
    eventType: 'payment.received',
    label: 'Payment received',
    description: 'Fires when any payment order succeeds (donation, membership, event registration, or curling registration).',
    templateVariables: [
      'orderId',
      'orderToken',
      'provider',
      'providerOrderId',
      'subjectType',
      'amountMinor',
      'currency',
      'status',
      'completedAt',
      'transactionId',
      'subject.eventTitle',
      'subject.eventSlug',
      'subject.eventStartDate',
      'subject.eventEndDate',
      'subject.registrantName',
      'subject.registrantEmail',
      'subject.donorName',
      'subject.donorEmail',
      'subject.memberName',
      'subject.seasonName',
    ],
  },
  {
    eventType: 'payment.refunded',
    label: 'Refund issued',
    description: 'Fires when a payment order is fully or partially refunded.',
    templateVariables: [
      'orderId',
      'orderToken',
      'provider',
      'providerOrderId',
      'subjectType',
      'amountMinor',
      'refundAmountMinor',
      'currency',
      'status',
      'completedAt',
      'transactionId',
      'subject.eventTitle',
      'subject.eventSlug',
      'subject.eventStartDate',
      'subject.eventEndDate',
      'subject.registrantName',
      'subject.registrantEmail',
      'subject.donorName',
      'subject.donorEmail',
      'subject.memberName',
      'subject.seasonName',
    ],
  },
  {
    eventType: 'event_registration.received',
    label: 'Event registration received',
    description: 'Fires when an event registration is confirmed by payment.',
    templateVariables: [
      'registrationId',
      'eventTitle',
      'eventSlug',
      'registrantName',
      'registrantEmail',
      'amountMinor',
      'currency',
      'orderId',
    ],
  },
  {
    eventType: 'event.created',
    label: 'Event created',
    description: 'Fires when a new club event is created, including duplicated events.',
    templateVariables: [
      'eventId',
      'eventTitle',
      'eventSlug',
      'eventUrl',
      'published',
      'visibility',
      'calendarTypeIds',
      'feeMinor',
      'currency',
      'createdByName',
      'createdByEmail',
      'registrationStart',
      'registrationCutoff',
      'cancellationCutoff',
      'eventStartDate',
      'eventEndDate',
      'createdAt',
      'updatedAt',
    ],
  },
];

const byEventType = new Map(WEBHOOK_EVENT_REGISTRY.map((entry) => [entry.eventType, entry]));

export function getWebhookEventRegistry(): WebhookEventRegistryEntry[] {
  return WEBHOOK_EVENT_REGISTRY;
}

export function isKnownWebhookEventType(value: string): value is WebhookEventType {
  return byEventType.has(value as WebhookEventType);
}

export function getWebhookEventDocumentation(eventType: string): WebhookEventRegistryEntry | undefined {
  return byEventType.get(eventType as WebhookEventType);
}

export function isKnownWebhookPayloadFormat(value: string): boolean {
  return value === 'json' || value === 'generic' || value === 'slack';
}

export function normalizeWebhookPayloadFormat(value: string | null | undefined): WebhookPayloadFormat {
  return value === 'slack' ? 'slack' : 'json';
}

export function getWebhookPayloadFormatLabel(format: string | null | undefined): string {
  return normalizeWebhookPayloadFormat(format) === 'slack' ? 'Slack' : 'JSON';
}
