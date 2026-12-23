import { describe, expect, test } from 'bun:test';
import { getWebhookEventRegistry, isKnownWebhookEventType } from './webhookEvents.js';
import { buildSampleWebhookData } from './webhookService.js';

describe('webhook event registry', () => {
  test('includes event.created for new club events', () => {
    expect(isKnownWebhookEventType('event.created')).toBe(true);
    expect(getWebhookEventRegistry().some((entry) => entry.eventType === 'event.created')).toBe(true);
  });

  test('sample event.created payload includes identifying event fields', () => {
    const data = buildSampleWebhookData('event.created');
    expect(data).toMatchObject({
      eventId: 0,
      eventTitle: 'Sample event',
      eventSlug: 'sample-event',
      published: false,
      visibility: 'public',
      calendarTypeIds: ['bonspiel'],
      feeMinor: 4500,
      currency: 'usd',
      eventStartDate: '2026-09-11',
      eventEndDate: '2026-09-13',
      createdByName: 'Sample Member',
      createdByEmail: 'member@example.com',
    });
    expect(typeof data.createdAt).toBe('string');
  });
});
