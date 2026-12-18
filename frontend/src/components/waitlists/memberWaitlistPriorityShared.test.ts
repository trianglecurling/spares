import { describe, expect, test } from 'bun:test';
import { summarizeMemberWaitlistChanges } from './memberWaitlistPriorityShared';

function entry(waitlistId: number, waitlistName: string, requiresByotRoster = false) {
  return { waitlistId, waitlistName, requiresByotRoster };
}

describe('summarizeMemberWaitlistChanges', () => {
  test('reports no changes when the list is unchanged', () => {
    const summary = summarizeMemberWaitlistChanges(
      [entry(1, 'Monday'), entry(2, 'Tuesday')],
      [entry(1, 'Monday'), entry(2, 'Tuesday')],
    );
    expect(summary.hasChanges).toBe(false);
    expect(summary.reordered).toBe(false);
  });

  test('summarizes joins, leaves, and the resulting order', () => {
    const summary = summarizeMemberWaitlistChanges(
      [entry(1, 'Monday'), entry(2, 'Tuesday')],
      [entry(3, 'Wednesday'), entry(1, 'Monday')],
    );
    expect(summary.hasChanges).toBe(true);
    expect(summary.joined.map((item) => item.waitlistName)).toEqual(['Wednesday']);
    expect(summary.left.map((item) => item.waitlistName)).toEqual(['Tuesday']);
    expect(summary.reordered).toBe(false);
    expect(summary.message).toContain('Join:');
    expect(summary.message).toContain('- Wednesday');
    expect(summary.message).toContain('Leave (you will lose your queue position):');
    expect(summary.message).toContain('- Tuesday');
    expect(summary.message).toContain('1. Wednesday');
    expect(summary.message).toContain('2. Monday');
  });

  test('explains that leaving a team waitlist removes the whole roster', () => {
    const summary = summarizeMemberWaitlistChanges(
      [entry(1, 'Doubles', true), entry(2, 'Monday')],
      [entry(2, 'Monday')],
    );
    expect(summary.message).toContain(
      'Leave (team waitlists remove the whole roster and email everyone):',
    );
    expect(summary.message).toContain('- Doubles');
  });

  test('detects a reorder of existing waitlists', () => {
    const summary = summarizeMemberWaitlistChanges(
      [entry(1, 'Monday'), entry(2, 'Tuesday')],
      [entry(2, 'Tuesday'), entry(1, 'Monday')],
    );
    expect(summary.reordered).toBe(true);
    expect(summary.joined).toEqual([]);
    expect(summary.left).toEqual([]);
    expect(summary.message).toContain('Your waitlist preference will be:');
    expect(summary.message).toContain('1. Tuesday');
    expect(summary.message).toContain('2. Monday');
  });
});
