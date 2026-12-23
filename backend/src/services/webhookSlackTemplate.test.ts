import { describe, expect, test } from 'bun:test';
import { buildSampleWebhookData, buildWebhookDeliveryBody } from './webhookService.js';
import { renderSlackTextTemplate } from './webhookSlackTemplate.js';

const EVENT_CREATED_TEMPLATE = `*Action required!* A new Event has been created on trianglecurling.com and must be matched to a QuickBooks product so registration payments get matched properly.

*Deadline for this task:* {{registrationStart}}

*Steps:*
1. Log into QuickBooks Online and go to *Products*.
2. Find the exact name of the QBO product that corresponds to registrations for *{{eventTitle}}*. If it does not exist, create a new product.
3. Copy the exact name of the QBO product.
4. Go to <https://trianglecurling.com/admin/payments/item-names|Admin → Payment Item Names>.
5. Find the new event, paste the QBO`;

describe('webhook delivery payloads', () => {
  test('default json webhooks keep the signed event envelope', () => {
    const data = buildSampleWebhookData('event.created');
    const body = JSON.parse(
      buildWebhookDeliveryBody('json', 'delivery-1', 'event.created', data),
    ) as Record<string, unknown>;

    expect(body).toMatchObject({
      id: 'delivery-1',
      apiVersion: '1',
      event: 'event.created',
      data,
    });
    expect(typeof body.createdAt).toBe('string');
    expect(body).not.toHaveProperty('text');
  });
});

describe('renderSlackTextTemplate', () => {
  test('renders the event.created QuickBooks template with club-local dates', () => {
    const rendered = renderSlackTextTemplate(
      EVENT_CREATED_TEMPLATE,
      {
        ...buildSampleWebhookData('event.created'),
        registrationStart: '2026-12-22T17:00:00.000Z',
      },
      'America/New_York',
    );

    expect(rendered).toContain('*Deadline for this task:* Dec 22, 2026 at 12:00 PM ET');
    expect(rendered).toContain('*Sample event*');
    expect(rendered).toContain('<https://trianglecurling.com/admin/payments/item-names|Admin → Payment Item Names>');
    expect(rendered).not.toContain('{{registrationStart}}');
    expect(rendered).not.toContain('{{eventTitle}}');
  });

  test('renders Not set when registrationStart is missing', () => {
    const rendered = renderSlackTextTemplate(
      'Deadline: {{registrationStart}}',
      { ...buildSampleWebhookData('event.created'), registrationStart: null },
      'America/New_York',
    );
    expect(rendered).toBe('Deadline: Not set');
  });

  test('escapes Slack mrkdwn in interpolated values and keeps template links', () => {
    const rendered = renderSlackTextTemplate(
      'Event *{{eventTitle}}* <https://trianglecurling.com/events/{{eventSlug}}|View event>',
      {
        eventTitle: 'Fall "Open" & <Clinic>\nDay 2',
        eventSlug: 'sample-event',
      },
    );

    expect(rendered).toBe(
      'Event *Fall "Open" &amp; &lt;Clinic&gt;\nDay 2* <https://trianglecurling.com/events/sample-event|View event>',
    );
  });

  test('slack delivery serializes the rendered template as text', () => {
    const body = JSON.parse(
      buildWebhookDeliveryBody(
        'slack',
        'delivery-2',
        'event.created',
        {
          ...buildSampleWebhookData('event.created'),
          registrationStart: '2026-12-22T17:00:00.000Z',
        },
        'New event {{eventTitle}} starts registration {{registrationStart}} at {{eventUrl}} ({{eventSlug}})',
      ),
    ) as { text: string };

    expect(body).toEqual({
      text: 'New event Sample event starts registration Dec 22, 2026 at 12:00 PM ET at https://trianglecurling.com/events/sample-event (sample-event)',
    });
  });
});
