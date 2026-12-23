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
      expect(payload.blocks).toHaveLength(1);
      expect(payload.blocks[0]?.text.text.length).toBeGreaterThan(0);
    }
  });

  test('summarizes event.created with the creating member', () => {
    const payload = buildSlackWebhookPayload('event.created', buildSampleWebhookData('event.created'));
    expect(payload.text).toContain('Event created: Sample event');
    expect(payload.text).toContain('Sample Member');
    expect(payload.blocks[0]?.text.text).toContain('member@example.com');
    expect(payload.blocks[0]?.text.text).toContain('Registration start');
    expect(payload.blocks[0]?.text.text).toContain('Registration cutoff');
    expect(payload.blocks[0]?.text.text).toContain('Cancellation cutoff');
  });

  test('escapes Slack mrkdwn control characters', () => {
    expect(escapeSlackMrkdwn('A & B <C>')).toBe('A &amp; B &lt;C&gt;');
  });
});
