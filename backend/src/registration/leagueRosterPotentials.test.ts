import { describe, expect, test } from 'bun:test';
import {
  classifyLeagueRosterPotential,
  compareThirdOrHigherPotentials,
  requestedLeagueSlotCap,
  selectTopWaitlistPotentialMembers,
  waitlistMemberHasOpenLeagueSlot,
} from './leagueRosterPotentials.js';

describe('classifyLeagueRosterPotential', () => {
  test('omits members already on the league roster', () => {
    expect(
      classifyLeagueRosterPotential({
        onLeagueRoster: true,
        guaranteeLabel: 'guaranteed_fallback',
        priorityRank: 3,
      }),
    ).toBeNull();
  });

  test('puts guaranteed fallbacks in the first potentials list', () => {
    expect(
      classifyLeagueRosterPotential({
        onLeagueRoster: false,
        guaranteeLabel: 'guaranteed_fallback',
        priorityRank: 3,
      }),
    ).toBe('guaranteed_fallback');
    expect(
      classifyLeagueRosterPotential({
        onLeagueRoster: false,
        guaranteeLabel: 'guaranteed_fallback',
        priorityRank: 2,
      }),
    ).toBe('guaranteed_fallback');
  });

  test('puts unrostered 3rd-or-higher choices in the second list', () => {
    expect(
      classifyLeagueRosterPotential({
        onLeagueRoster: false,
        guaranteeLabel: 'waitlisted',
        priorityRank: 3,
      }),
    ).toBe('third_or_higher');
    expect(
      classifyLeagueRosterPotential({
        onLeagueRoster: false,
        guaranteeLabel: 'subject_to_availability',
        priorityRank: 4,
      }),
    ).toBe('third_or_higher');
  });

  test('omits unrostered first and second choices that are not fallbacks', () => {
    expect(
      classifyLeagueRosterPotential({
        onLeagueRoster: false,
        guaranteeLabel: 'waitlisted',
        priorityRank: 1,
      }),
    ).toBeNull();
    expect(
      classifyLeagueRosterPotential({
        onLeagueRoster: false,
        guaranteeLabel: 'subject_to_availability',
        priorityRank: 2,
      }),
    ).toBeNull();
  });
});

describe('waitlist potential slots', () => {
  test('caps requested leagues at 2', () => {
    expect(requestedLeagueSlotCap(1)).toBe(1);
    expect(requestedLeagueSlotCap(2)).toBe(2);
    expect(requestedLeagueSlotCap(3)).toBe(2);
    expect(requestedLeagueSlotCap(null)).toBe(2);
  });

  test('keeps members who still have room under the cap', () => {
    expect(waitlistMemberHasOpenLeagueSlot(0, 1)).toBe(true);
    expect(waitlistMemberHasOpenLeagueSlot(1, 1)).toBe(false);
    expect(waitlistMemberHasOpenLeagueSlot(1, 2)).toBe(true);
    expect(waitlistMemberHasOpenLeagueSlot(2, 2)).toBe(false);
    expect(waitlistMemberHasOpenLeagueSlot(2, 3)).toBe(false);
    expect(waitlistMemberHasOpenLeagueSlot(1, 3)).toBe(true);
  });

  test('returns the first 10 qualifying waitlist names in queue order', () => {
    const selected = selectTopWaitlistPotentialMembers({
      entries: [
        { memberIds: [1], desiredLeagueCount: 1 },
        { memberIds: [2, 3], desiredLeagueCount: 2 },
        { memberIds: [4], desiredLeagueCount: 2 },
        { memberIds: [5], desiredLeagueCount: 1 },
        { memberIds: [6], desiredLeagueCount: 2 },
        { memberIds: [7], desiredLeagueCount: 2 },
        { memberIds: [8], desiredLeagueCount: 2 },
        { memberIds: [9], desiredLeagueCount: 2 },
        { memberIds: [10], desiredLeagueCount: 2 },
        { memberIds: [11], desiredLeagueCount: 2 },
        { memberIds: [12], desiredLeagueCount: 2 },
        { memberIds: [13], desiredLeagueCount: 2 },
      ],
      rosteredLeagueCountByMemberId: new Map([
        [1, 1],
        [2, 1],
        [3, 2],
        [4, 0],
        [5, 0],
      ]),
      desiredLeagueCountByMemberId: new Map(),
      currentLeagueRosterIds: new Set([4]),
      registeredForLeagueMemberIds: new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
    });

    expect(selected.map((row) => row.memberId)).toEqual([2, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(selected[0]).toEqual({ memberId: 2, waitlistPosition: 2 });
  });

  test('omits waitlist names who did not register with the league on their priority list', () => {
    const selected = selectTopWaitlistPotentialMembers({
      entries: [
        { memberIds: [1], desiredLeagueCount: 2 },
        { memberIds: [2], desiredLeagueCount: 2 },
      ],
      rosteredLeagueCountByMemberId: new Map(),
      desiredLeagueCountByMemberId: new Map(),
      currentLeagueRosterIds: new Set(),
      registeredForLeagueMemberIds: new Set([2]),
    });

    expect(selected).toEqual([{ memberId: 2, waitlistPosition: 2 }]);
  });
});

describe('compareThirdOrHigherPotentials', () => {
  test('orders by choice rank, then longer club tenure', () => {
    const rows = [
      { memberId: 1, name: 'Ann', priorityRank: 4, clubTenure: { kind: 'years' as const, years: 10 } },
      { memberId: 2, name: 'Bea', priorityRank: 3, clubTenure: { kind: 'years' as const, years: 1 } },
      { memberId: 3, name: 'Cal', priorityRank: 3, clubTenure: { kind: 'years' as const, years: 8 } },
      { memberId: 4, name: 'Dee', priorityRank: 5, clubTenure: { kind: 'new' as const, years: null } },
    ];
    expect([...rows].sort(compareThirdOrHigherPotentials).map((row) => row.memberId)).toEqual([3, 2, 1, 4]);
  });
});
