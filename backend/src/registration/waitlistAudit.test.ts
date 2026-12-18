import { describe, expect, test } from 'bun:test';
import type { WaitlistAuditActionSqlite } from '../db/drizzle-schema.js';
import {
  WAITLIST_AUDIT_EVENT_TYPES,
  formatWaitlistAuditSummary,
  waitlistAuditActionsForEventType,
  waitlistAuditEventTypeForAction,
} from './waitlistAudit.js';

describe('waitlist audit summaries', () => {
  test('entry_removed includes member name and queue position', () => {
    expect(
      formatWaitlistAuditSummary({
        action: 'entry_removed',
        memberName: 'John Smith',
        position: 14,
        queueTotal: 16,
      })
    ).toBe('John Smith (position #14 of 16) removed from waitlist');
  });

  test('offer_sent includes offer type and member name', () => {
    expect(
      formatWaitlistAuditSummary({
        action: 'offer_sent',
        memberName: 'Jane Doe',
        offerType: 'permanent',
      })
    ).toBe('permanent waitlist offer sent to Jane Doe');
  });

  test('entry_created includes team roster members when provided', () => {
    expect(
      formatWaitlistAuditSummary({
        action: 'entry_created',
        memberName: 'John Smith',
        position: 2,
        queueTotal: 5,
        teamRosterText: 'John Smith\nJane Doe\nBob Jones\nSue Lee',
      })
    ).toBe(
      'John Smith (position #2 of 5) added to waitlist · Team: John Smith, Jane Doe, Bob Jones, Sue Lee'
    );
  });

  test('offer_preference_changed names the member', () => {
    expect(
      formatWaitlistAuditSummary({
        action: 'offer_preference_changed',
        memberName: 'John Smith',
      })
    ).toBe("John Smith's waitlist offer preference changed");
  });

  test('entry_reordered names the member and both positions', () => {
    expect(
      formatWaitlistAuditSummary({
        action: 'entry_reordered',
        memberName: 'Jane Doe',
        fromPosition: 2,
        toPosition: 5,
      })
    ).toBe('Jane Doe moved from position #2 to position #5 on the waitlist');
  });

  test('every audit action belongs to one filter type', () => {
    const actions: WaitlistAuditActionSqlite[] = [
      'entry_created',
      'entry_removed',
      'entry_reordered',
      'entry_rolled_over',
      'entry_converted_add_to_replace',
      'entry_converted_replace_to_add',
      'replacement_league_changed',
      'offer_sent',
      'offer_accepted',
      'offer_declined',
      'offer_cancelled',
      'offer_expired_accepted',
      'offer_expired_declined',
      'decline_count_changed',
      'entry_moved_to_bottom',
      'entry_placed',
      'staff_correction',
      'offer_preference_changed',
      'entry_preference_skipped',
      'entry_priority_changed',
      'waitlist_frozen',
      'frozen_count_changed',
    ];
    const seen = actions.map((action) => waitlistAuditEventTypeForAction(action).id);
    expect(new Set(seen).size).toBeGreaterThan(0);
    expect(seen).toHaveLength(actions.length);
    for (const type of WAITLIST_AUDIT_EVENT_TYPES) {
      const mapped = waitlistAuditActionsForEventType(type.id);
      expect(mapped.length).toBeGreaterThan(0);
      for (const action of mapped) {
        expect(waitlistAuditEventTypeForAction(action).id).toBe(type.id);
      }
    }
    expect(waitlistAuditEventTypeForAction('entry_created').label).toBe('Joined');
    expect(waitlistAuditEventTypeForAction('entry_reordered').label).toBe('Reordered');
    expect(waitlistAuditEventTypeForAction('entry_removed').label).toBe('Removed');
  });

  test('entry_priority_changed names the member', () => {
    expect(
      formatWaitlistAuditSummary({
        action: 'entry_priority_changed',
        memberName: 'John Smith',
      })
    ).toBe("John Smith's waitlist preference order changed");
  });
});
