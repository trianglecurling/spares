import { describe, expect, test } from 'bun:test';
import { buildSampleWebhookData } from './webhookService.js';
import { buildSlackWebhookPayload, escapeSlackMrkdwn } from './webhookSlackFormat.js';

describe('buildSlackWebhookPayload', () => {
  test('includes required Slack text for every supported event type', () => {
    for (const eventType of [
      'payment.received',
      'payment.refunded',
      'event_registration.received',
      'event.created',
    ] as const) {
      const payload = buildSlackWebhookPayload(eventType, buildSampleWebhookData(eventType));
      expect(payload.text.length).toBeGreaterThan(0);
    }
  });

  test('summarizes event.created with the creating member', () => {
    const payload = buildSlackWebhookPayload('event.created', buildSampleWebhookData('event.created'));
    expect(payload.text).toContain('Event created: Sample event');
    expect(payload.text).toContain('Sample Member');
    expect(payload.text).toContain('member@example.com');
    expect(payload.text).toContain('Registration start');
    expect(payload.text).toContain('Registration cutoff');
    expect(payload.text).toContain('Cancellation cutoff');
  });

  test('escapes Slack mrkdwn control characters', () => {
    expect(escapeSlackMrkdwn('A & B <C>')).toBe('A &amp; B &lt;C&gt;');
  });
});
