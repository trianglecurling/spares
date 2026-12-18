import { describe, expect, test } from 'bun:test';
import {
  hasTuesdayEveningSelected,
  promoteBackupWaitlistOrder,
} from './tuesdayBackupWaitlist.js';
import { league } from './registrationTestFixtures.js';

describe('tuesdayBackupWaitlist', () => {
  test('detects when Tuesday Evening (play-in league) is selected on the priority list', () => {
    const tuesday = league({ id: 1, name: 'Tuesday Evening', isPlayInBased: true });
    const monday = league({ id: 2, name: 'Monday Night', isPlayInBased: false });
    const leagues = { 1: tuesday, 2: monday };

    expect(hasTuesdayEveningSelected([{ leagueId: 2, priorityRank: 1 }], leagues)).toBe(false);
    expect(
      hasTuesdayEveningSelected(
        [
          { leagueId: 1, priorityRank: 1 },
          { leagueId: 2, priorityRank: 2 },
        ],
        leagues,
      ),
    ).toBe(true);
  });

  test('promotes an existing waitlist to #1 and shifts other waitlists down in order', () => {
    const entries = [
      { id: 10, waitlistId: 100, priorityRank: 1, joinedAt: '2026-01-01T00:00:00Z' },
      { id: 20, waitlistId: 200, priorityRank: 2, joinedAt: '2026-01-02T00:00:00Z' },
      { id: 30, waitlistId: 300, priorityRank: 3, joinedAt: '2026-01-03T00:00:00Z' },
    ];

    expect(promoteBackupWaitlistOrder(entries, 300, new Set())).toEqual([
      { id: 30, waitlistId: 300, priorityRank: 1 },
      { id: 10, waitlistId: 100, priorityRank: 2 },
      { id: 20, waitlistId: 200, priorityRank: 3 },
    ]);
  });

  test('places a newly joined waitlist at #1 ahead of existing waitlists', () => {
    const entries = [
      { id: 10, waitlistId: 100, priorityRank: 1, joinedAt: '2026-01-01T00:00:00Z' },
      { id: 20, waitlistId: 200, priorityRank: 2, joinedAt: '2026-01-02T00:00:00Z' },
      { id: 40, waitlistId: 400, priorityRank: 1, joinedAt: '2026-02-01T00:00:00Z' },
    ];

    expect(promoteBackupWaitlistOrder(entries, 400, new Set())).toEqual([
      { id: 40, waitlistId: 400, priorityRank: 1 },
      { id: 10, waitlistId: 100, priorityRank: 2 },
      { id: 20, waitlistId: 200, priorityRank: 3 },
    ]);
  });

  test('keeps team (BYOT) waitlists clamped above individual waitlists', () => {
    const entries = [
      { id: 10, waitlistId: 100, priorityRank: 1, joinedAt: '2026-01-01T00:00:00Z' },
      { id: 20, waitlistId: 200, priorityRank: 2, joinedAt: '2026-01-02T00:00:00Z' },
      { id: 30, waitlistId: 300, priorityRank: 3, joinedAt: '2026-01-03T00:00:00Z' },
    ];

    // Waitlist 100 is a BYOT waitlist; promoting individual waitlist 300 still keeps 100 at #1
    expect(promoteBackupWaitlistOrder(entries, 300, new Set([100]))).toEqual([
      { id: 10, waitlistId: 100, priorityRank: 1 },
      { id: 30, waitlistId: 300, priorityRank: 2 },
      { id: 20, waitlistId: 200, priorityRank: 3 },
    ]);
  });
});
