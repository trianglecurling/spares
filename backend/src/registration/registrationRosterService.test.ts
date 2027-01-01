import { describe, expect, test } from 'bun:test';
import {
  guaranteedPlacementsFromEvaluation,
  juniorRecreationalLeagueIdFromLeagues,
  registrationStatusCommitsRoster,
  rosterLeagueIdsToKeep,
  rosterPlacementsForRegistration,
  shouldRemoveOrphanedRosterRow,
} from './registrationRosterService.js';
import { evaluateLeaguePriorities } from './leaguePriorityEvaluation.js';
import { league, priority, registrationContext } from './registrationTestFixtures.js';

describe('registrationRosterService', () => {
  test('registrationStatusCommitsRoster is true for submitted and unpaid statuses', () => {
    expect(registrationStatusCommitsRoster('confirmed')).toBe(true);
    expect(registrationStatusCommitsRoster('paid')).toBe(true);
    expect(registrationStatusCommitsRoster('awaiting_placement')).toBe(true);
    expect(registrationStatusCommitsRoster('awaiting_staff_review')).toBe(true);
    expect(registrationStatusCommitsRoster('awaiting_payment')).toBe(true);
    expect(registrationStatusCommitsRoster('payment_started')).toBe(true);
    expect(registrationStatusCommitsRoster('submitted')).toBe(true);
  });

  test('registrationStatusCommitsRoster is false for drafts and canceled registrations', () => {
    expect(registrationStatusCommitsRoster('shell_complete')).toBe(false);
    expect(registrationStatusCommitsRoster('cancelled')).toBe(false);
    expect(registrationStatusCommitsRoster('identity_incomplete')).toBe(false);
  });
});

describe('roster placements derived from the priority list', () => {
  test('only guaranteed returns reach the roster; fallbacks stay held off the roster', () => {
    const context = registrationContext({
      desiredLeagueCount: 3,
      priorities: [
        priority({ leagueId: 100, priorityRank: 1 }),
        priority({ leagueId: 101, priorityRank: 2 }),
        priority({ leagueId: 102, priorityRank: 3 }),
      ],
      leagues: {
        100: league({ id: 100, predecessorLeagueId: 90 }),
        101: league({ id: 101, predecessorLeagueId: null }),
        102: league({ id: 102, predecessorLeagueId: 92 }),
        90: league({ id: 90, predecessorLeagueId: null }),
        92: league({ id: 92, predecessorLeagueId: null }),
      },
      participatedLeagueIds: [90, 92],
    });

    expect(guaranteedPlacementsFromEvaluation(evaluateLeaguePriorities(context))).toEqual([
      { leagueId: 100, placementType: 'guaranteed_return' },
    ]);
    expect(rosterPlacementsForRegistration(context, evaluateLeaguePriorities(context))).toEqual([
      { leagueId: 100, placementType: 'guaranteed_return' },
    ]);
  });

  test('a list with nothing guaranteed places nobody', () => {
    const context = registrationContext({
      leagues: { 100: league({ id: 100, predecessorLeagueId: null }) },
      participatedLeagueIds: [],
    });
    expect(guaranteedPlacementsFromEvaluation(evaluateLeaguePriorities(context))).toEqual([]);
  });

  test('open registration does not roster vacant leagues', () => {
    const context = registrationContext({
      registrationState: 'open',
      desiredLeagueCount: 2,
      participatedLeagueIds: [],
      priorities: [
        priority({ leagueId: 50, priorityRank: 1 }),
        priority({ leagueId: 51, priorityRank: 2 }),
      ],
      leagues: {
        50: league({ id: 50, predecessorLeagueId: null, openSpotCount: 8, activeWaitlistEntryCount: 0 }),
        51: league({ id: 51, predecessorLeagueId: null, openSpotCount: 8, activeWaitlistEntryCount: 0 }),
      },
    });
    expect(rosterPlacementsForRegistration(context, evaluateLeaguePriorities(context))).toEqual([]);
  });

  test('an open-registration sabbatical-fill vacancy is not rostered from the priority list', () => {
    const context = registrationContext({
      registrationState: 'open',
      desiredLeagueCount: 1,
      participatedLeagueIds: [],
      priorities: [priority({ leagueId: 50, priorityRank: 1 })],
      leagues: {
        50: league({
          id: 50,
          predecessorLeagueId: null,
          openSpotCount: 0,
          activeWaitlistEntryCount: 2,
          temporarySabbaticalFillVacancyCount: 1,
        }),
      },
    });
    expect(rosterPlacementsForRegistration(context, evaluateLeaguePriorities(context))).toEqual([]);
  });

  test('a subject-to-availability league is not rostered until staff places it', () => {
    const context = registrationContext({
      desiredLeagueCount: 1,
      participatedLeagueIds: [],
      priorities: [priority({ leagueId: 50, priorityRank: 1 })],
      leagues: {
        50: league({ id: 50, predecessorLeagueId: null, allowsWaitlist: false, name: 'Junior Advanced Commitment' }),
      },
    });
    expect(rosterPlacementsForRegistration(context, evaluateLeaguePriorities(context))).toEqual([]);
  });

  test('a waitlisted leftover is not rostered', () => {
    const context = registrationContext({
      desiredLeagueCount: 1,
      participatedLeagueIds: [],
      priorities: [priority({ leagueId: 50, priorityRank: 1 })],
      leagues: {
        50: league({ id: 50, predecessorLeagueId: null, allowsWaitlist: true }),
      },
    });
    expect(rosterPlacementsForRegistration(context, evaluateLeaguePriorities(context))).toEqual([]);
  });

  test('a subject-to-availability backup below the desired count is not rostered', () => {
    const context = registrationContext({
      desiredLeagueCount: 1,
      participatedLeagueIds: [],
      priorities: [
        priority({ leagueId: 50, priorityRank: 1 }),
        priority({ leagueId: 51, priorityRank: 2 }),
      ],
      leagues: {
        50: league({ id: 50, predecessorLeagueId: null, allowsWaitlist: false }),
        51: league({ id: 51, predecessorLeagueId: null, allowsWaitlist: false }),
      },
    });
    expect(rosterPlacementsForRegistration(context, evaluateLeaguePriorities(context))).toEqual([]);
  });
});

describe('Junior Recreational roster placement', () => {
  test('uses the league marked as the Junior Recreational program', () => {
    expect(
      juniorRecreationalLeagueIdFromLeagues({
        1: league({ id: 1, name: 'Tuesday Evening' }),
        2: league({ id: 2, name: 'Youth program', isJuniorRecreational: true }),
      }),
    ).toBe(2);
    expect(juniorRecreationalLeagueIdFromLeagues({ 1: league({ id: 1 }) })).toBeNull();
  });

  test('a Junior Recreational registration is placed on the flagged program league', () => {
    const juniorLeague = league({
      id: 200,
      name: 'Youth program',
      isJuniorRecreational: true,
      predecessorLeagueId: null,
      registrationFeeMinor: 0,
    });
    const context = registrationContext({
      membershipOption: 'junior_recreational',
      priorities: [],
      desiredLeagueCount: null,
      selections: [],
      participatedLeagueIds: [],
      leagues: { 200: juniorLeague },
    });
    expect(rosterPlacementsForRegistration(context, evaluateLeaguePriorities(context))).toEqual([
      { leagueId: 200, placementType: 'new_placement' },
    ]);
  });

  test('regular membership does not place onto a Junior Recreational league', () => {
    const context = registrationContext({
      leagues: {
        200: league({ id: 200, name: 'Youth program', isJuniorRecreational: true, predecessorLeagueId: null }),
      },
      participatedLeagueIds: [],
      priorities: [],
      desiredLeagueCount: null,
    });
    expect(rosterPlacementsForRegistration(context, evaluateLeaguePriorities(context))).toEqual([]);
  });
});

describe('shouldRemoveOrphanedRosterRow', () => {
  test('never drops a roster seat when a registration is saved or paid', () => {
    const keep = new Set([34]);
    expect(
      shouldRemoveOrphanedRosterRow(
        { league_id: 30, is_temporary_sabbatical_fill: 0, placement_type: 'play_in' },
        keep,
      ),
    ).toBe(false);
    expect(
      shouldRemoveOrphanedRosterRow(
        { league_id: 21, is_temporary_sabbatical_fill: 1, placement_type: 'temporary_sabbatical_fill' },
        keep,
      ),
    ).toBe(false);
    expect(
      shouldRemoveOrphanedRosterRow(
        { league_id: 36, is_temporary_sabbatical_fill: 0, placement_type: 'staff_manual' },
        keep,
      ),
    ).toBe(false);
    expect(
      shouldRemoveOrphanedRosterRow(
        { league_id: 27, is_temporary_sabbatical_fill: 0, placement_type: 'new_placement' },
        keep,
      ),
    ).toBe(false);
    expect(
      shouldRemoveOrphanedRosterRow(
        { league_id: 36, is_temporary_sabbatical_fill: 0, placement_type: 'waitlist' },
        keep,
      ),
    ).toBe(false);
  });
});

describe('rosterLeagueIdsToKeep', () => {
  test('keeps selected leagues when open evaluation grants no new placements', () => {
    expect(
      [...rosterLeagueIdsToKeep({
        selectedLeagueIds: [34, 27],
        placements: [],
      })].sort((a, b) => a - b),
    ).toEqual([27, 34]);
  });

  test('keep-set for granted seats does not invent unlisted leagues', () => {
    expect(
      [...rosterLeagueIdsToKeep({
        selectedLeagueIds: [34],
        placements: [{ leagueId: 34 }],
      })],
    ).toEqual([34]);
  });

  test('keeps a newly granted placement that is not yet on the stored list', () => {
    expect(
      [...rosterLeagueIdsToKeep({
        selectedLeagueIds: [34],
        placements: [{ leagueId: 34 }, { leagueId: 200 }],
      })].sort((a, b) => a - b),
    ).toEqual([34, 200]);
  });

  test('honors excludeLeagueIds over both selected and granted leagues', () => {
    expect(
      [...rosterLeagueIdsToKeep({
        selectedLeagueIds: [34, 27],
        placements: [{ leagueId: 27 }],
        excludeLeagueIds: [27],
      })],
    ).toEqual([34]);
  });
});
