import { describe, expect, test } from 'bun:test';
import {
  entryTeamAccountMemberIdSet,
  filterPriorSessionTeamMembers,
  sameEntryTeamMemberIdSet,
} from './leagueEntryService.js';

describe('entry team roster identity', () => {
  test('same members in different order are equal', () => {
    const johnFirst = entryTeamAccountMemberIdSet([
      { member_id: 1 },
      { memberId: 2 },
      { member_id: 3 },
      { member_id: 4 },
    ]);
    const benFirst = entryTeamAccountMemberIdSet([
      { member_id: 4 },
      { member_id: 3 },
      { member_id: 1 },
      { member_id: 2 },
    ]);
    expect(sameEntryTeamMemberIdSet(johnFirst, benFirst)).toBe(true);
  });

  test('different membership is not equal', () => {
    const teamA = entryTeamAccountMemberIdSet([{ member_id: 1 }, { member_id: 2 }, { member_id: 3 }, { member_id: 4 }]);
    const teamB = entryTeamAccountMemberIdSet([{ member_id: 1 }, { member_id: 2 }, { member_id: 3 }, { member_id: 5 }]);
    expect(sameEntryTeamMemberIdSet(teamA, teamB)).toBe(false);
  });

  test('empty sets are not treated as matching teams', () => {
    expect(sameEntryTeamMemberIdSet(new Set(), new Set())).toBe(false);
  });
});

describe('filterPriorSessionTeamMembers', () => {
  test('returns the registrant plus uncommitted prior-session teammates up to teamSize', () => {
    const members = [
      { memberId: 10, memberName: 'Alex' },
      { memberId: 20, memberName: 'Blair' },
      { memberId: 30, memberName: 'Casey' },
      { memberId: 40, memberName: 'Devon' },
      { memberId: 50, memberName: 'Extra Sub' },
    ];
    expect(
      filterPriorSessionTeamMembers({
        members,
        registrantMemberId: 10,
        committedOtherMemberIds: new Set(),
        teamSize: 4,
      }),
    ).toEqual([
      { memberId: 10, memberName: 'Alex', pendingName: null },
      { memberId: 20, memberName: 'Blair', pendingName: null },
      { memberId: 30, memberName: 'Casey', pendingName: null },
      { memberId: 40, memberName: 'Devon', pendingName: null },
    ]);
  });

  test('omits prior-session teammates already committed to another declared team this session', () => {
    const members = [
      { memberId: 10, memberName: 'Alex' },
      { memberId: 20, memberName: 'Blair' },
      { memberId: 30, memberName: 'Casey' },
      { memberId: 40, memberName: 'Devon' },
    ];
    expect(
      filterPriorSessionTeamMembers({
        members,
        registrantMemberId: 10,
        committedOtherMemberIds: new Set([30]),
        teamSize: 4,
      }),
    ).toEqual([
      { memberId: 10, memberName: 'Alex', pendingName: null },
      { memberId: 20, memberName: 'Blair', pendingName: null },
      { memberId: 40, memberName: 'Devon', pendingName: null },
    ]);
  });

  test('returns empty when no uncommitted prior-session teammates remain', () => {
    const members = [
      { memberId: 10, memberName: 'Alex' },
      { memberId: 20, memberName: 'Blair' },
    ];
    expect(
      filterPriorSessionTeamMembers({
        members,
        registrantMemberId: 10,
        committedOtherMemberIds: new Set([20]),
        teamSize: 4,
      }),
    ).toEqual([]);
  });
});
