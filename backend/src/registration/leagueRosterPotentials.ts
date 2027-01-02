import { and, desc, eq, inArray } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import { memberContactEmails } from '../utils/memberParentEmail.js';
import {
  emptyLeagueRosterManagerInsight,
  loadLeagueRosterManagerInsights,
  type LeagueRosterManagerInsight,
} from '../routes/leagueRosterManagerInsights.js';
import { isSubmittedCurlerRegistrationStatus } from './registrationDraftProgress.js';
import type { LeaguePriorityGuaranteeLabel } from './leaguePriorityRules.js';
import { loadRosterRegistrationStatuses } from './rosterRegistrationStatusService.js';
import { loadRenderedWaitlistOrder } from './waitlistQueueService.js';
import { isTuesdayEveningLeague, isTuesdayPlaydownTeam } from './waitlistTuesdayEveningBadges.js';
import { clubTenureSortYears } from '../services/memberMembershipCardService.js';

export const ROSTER_WAITLIST_POTENTIAL_LIMIT = 10;

export type LeagueRosterPotentialKind = 'guaranteed_fallback' | 'third_or_higher';

export type LeagueRosterPotentialMember = {
  memberId: number;
  name: string;
  email: string | null;
  parentEmail: string | null;
  guaranteeLabel: LeaguePriorityGuaranteeLabel | null;
  priorityRank: number | null;
  inTuesdayPlayIn: boolean;
  waitlistPosition: number | null;
} & LeagueRosterManagerInsight;

export type LeagueRosterPotentials = {
  guaranteedFallbacks: LeagueRosterPotentialMember[];
  waitlistCandidates: LeagueRosterPotentialMember[];
  thirdOrHigherChoices: LeagueRosterPotentialMember[];
};

/** Cap used for waitlist potentials: remaining room under min(requested leagues, 2). */
export function requestedLeagueSlotCap(desiredLeagueCount: number | null | undefined): number {
  if (desiredLeagueCount == null || desiredLeagueCount <= 0) return 2;
  return Math.min(desiredLeagueCount, 2);
}

export function waitlistMemberHasOpenLeagueSlot(
  rosteredLeagueCount: number,
  desiredLeagueCount: number | null | undefined,
): boolean {
  return rosteredLeagueCount < requestedLeagueSlotCap(desiredLeagueCount);
}

/**
 * Walk the waitlist in rendered order and keep the first qualifying member names.
 * Team entries contribute each linked member who still has an open slot.
 */
export function selectTopWaitlistPotentialMembers(input: {
  entries: Array<{ memberIds: number[]; desiredLeagueCount: number | null }>;
  rosteredLeagueCountByMemberId: ReadonlyMap<number, number>;
  desiredLeagueCountByMemberId: ReadonlyMap<number, number | null>;
  currentLeagueRosterIds: ReadonlySet<number>;
  registeredForLeagueMemberIds: ReadonlySet<number>;
  limit?: number;
}): Array<{ memberId: number; waitlistPosition: number }> {
  const limit = input.limit ?? ROSTER_WAITLIST_POTENTIAL_LIMIT;
  const selected: Array<{ memberId: number; waitlistPosition: number }> = [];
  const seen = new Set<number>();

  for (const [index, entry] of input.entries.entries()) {
    for (const memberId of entry.memberIds) {
      if (selected.length >= limit) return selected;
      if (seen.has(memberId) || input.currentLeagueRosterIds.has(memberId)) continue;
      if (!input.registeredForLeagueMemberIds.has(memberId)) continue;
      const desiredLeagueCount =
        input.desiredLeagueCountByMemberId.get(memberId) ?? entry.desiredLeagueCount;
      const rosteredLeagueCount = input.rosteredLeagueCountByMemberId.get(memberId) ?? 0;
      if (!waitlistMemberHasOpenLeagueSlot(rosteredLeagueCount, desiredLeagueCount)) continue;
      seen.add(memberId);
      selected.push({ memberId, waitlistPosition: index + 1 });
    }
  }

  return selected;
}

/**
 * Unrostered registrants a league manager may still see join this league:
 * guaranteed fallbacks first, then anyone who ranked the league 3rd or lower.
 * Fallbacks stay in the first list even when that league is a 3rd-or-higher choice.
 */
export function classifyLeagueRosterPotential(input: {
  onLeagueRoster: boolean;
  guaranteeLabel: string | null | undefined;
  priorityRank: number | null | undefined;
}): LeagueRosterPotentialKind | null {
  if (input.onLeagueRoster) return null;
  if (input.guaranteeLabel === 'guaranteed_fallback') return 'guaranteed_fallback';
  if (input.priorityRank != null && input.priorityRank >= 3) return 'third_or_higher';
  return null;
}

/** 3rd choices before 4ths before 5ths, then longer club tenure first. */
export function compareThirdOrHigherPotentials(
  a: Pick<LeagueRosterPotentialMember, 'priorityRank' | 'clubTenure' | 'name' | 'memberId'>,
  b: Pick<LeagueRosterPotentialMember, 'priorityRank' | 'clubTenure' | 'name' | 'memberId'>,
): number {
  const rankA = a.priorityRank ?? Number.POSITIVE_INFINITY;
  const rankB = b.priorityRank ?? Number.POSITIVE_INFINITY;
  if (rankA !== rankB) return rankA - rankB;
  const tenureA = clubTenureSortYears(a.clubTenure);
  const tenureB = clubTenureSortYears(b.clubTenure);
  if (tenureA !== tenureB) return tenureB - tenureA;
  return a.name.localeCompare(b.name) || a.memberId - b.memberId;
}

export async function loadLeagueRosterPotentials(leagueId: number): Promise<LeagueRosterPotentials | null> {
  const { db, schema } = getDrizzleDb();
  const [league] = await db
    .select({
      id: schema.leagues.id,
      sessionId: schema.leagues.session_id,
      waitlistId: schema.leagues.waitlist_id,
    })
    .from(schema.leagues)
    .where(eq(schema.leagues.id, leagueId))
    .limit(1);
  if (!league) return null;

  const empty: LeagueRosterPotentials = {
    guaranteedFallbacks: [],
    waitlistCandidates: [],
    thirdOrHigherChoices: [],
  };
  if (league.sessionId == null) return empty;

  const rosterRows = await db
    .select({ memberId: schema.leagueRoster.member_id })
    .from(schema.leagueRoster)
    .where(eq(schema.leagueRoster.league_id, leagueId));
  const rosterIds = new Set(rosterRows.map((row) => row.memberId));

  const listedMemberIds = await loadSubmittedMemberIdsListingLeague(league.sessionId, leagueId);
  const listedCandidateIds = listedMemberIds.filter((memberId) => !rosterIds.has(memberId));
  const waitlistSelection = await loadWaitlistPotentialSelection({
    waitlistId: league.waitlistId,
    sessionId: league.sessionId,
    leagueId: league.id,
    currentLeagueRosterIds: rosterIds,
  });
  const candidateIds = [...new Set([...listedCandidateIds, ...waitlistSelection.map((row) => row.memberId)])];
  if (candidateIds.length === 0) return empty;

  const [statusByMemberId, tuesdayPlayInMemberIds, insightsByMemberId, memberRows] = await Promise.all([
    loadRosterRegistrationStatuses(leagueId, candidateIds),
    loadTuesdayPlayInMemberIds(league.sessionId, candidateIds),
    loadLeagueRosterManagerInsights(leagueId, candidateIds),
    db
      .select({
        id: schema.members.id,
        name: schema.members.name,
        email: schema.members.email,
        guardian_email: schema.members.guardian_email,
        date_of_birth: schema.members.date_of_birth,
      })
      .from(schema.members)
      .where(inArray(schema.members.id, candidateIds)),
  ]);

  const memberById = new Map(memberRows.map((row) => [row.id, row]));
  const guaranteedFallbacks: LeagueRosterPotentialMember[] = [];
  const thirdOrHigherChoices: LeagueRosterPotentialMember[] = [];

  for (const memberId of listedCandidateIds) {
    const row = memberById.get(memberId);
    if (!row) continue;
    const status = statusByMemberId.get(row.id);
    const kind = classifyLeagueRosterPotential({
      onLeagueRoster: false,
      guaranteeLabel: status?.guaranteeLabel ?? null,
      priorityRank: status?.priorityRank ?? null,
    });
    if (!kind) continue;
    const member = toPotentialMember({
      row,
      status,
      tuesdayPlayInMemberIds,
      insightsByMemberId,
      waitlistPosition: null,
    });
    if (kind === 'guaranteed_fallback') guaranteedFallbacks.push(member);
    else thirdOrHigherChoices.push(member);
  }

  const waitlistCandidates = waitlistSelection.flatMap((selection) => {
    const row = memberById.get(selection.memberId);
    if (!row) return [];
    return [
      toPotentialMember({
        row,
        status: statusByMemberId.get(row.id),
        tuesdayPlayInMemberIds,
        insightsByMemberId,
        waitlistPosition: selection.waitlistPosition,
      }),
    ];
  });

  const byName = (a: LeagueRosterPotentialMember, b: LeagueRosterPotentialMember) =>
    a.name.localeCompare(b.name) || a.memberId - b.memberId;
  guaranteedFallbacks.sort(byName);
  thirdOrHigherChoices.sort(compareThirdOrHigherPotentials);

  return { guaranteedFallbacks, waitlistCandidates, thirdOrHigherChoices };
}

function toPotentialMember(input: {
  row: {
    id: number;
    name: string;
    email: string | null;
    guardian_email: string | null;
    date_of_birth: unknown;
  };
  status: { guaranteeLabel: LeaguePriorityGuaranteeLabel; priorityRank: number } | undefined;
  tuesdayPlayInMemberIds: ReadonlySet<number>;
  insightsByMemberId: Map<number, LeagueRosterManagerInsight>;
  waitlistPosition: number | null;
}): LeagueRosterPotentialMember {
  const insights = input.insightsByMemberId.get(input.row.id) ?? emptyLeagueRosterManagerInsight();
  return {
    memberId: input.row.id,
    name: input.row.name,
    ...memberContactEmails(input.row),
    guaranteeLabel: input.status?.guaranteeLabel ?? null,
    priorityRank: input.status?.priorityRank ?? null,
    inTuesdayPlayIn: input.tuesdayPlayInMemberIds.has(input.row.id),
    waitlistPosition: input.waitlistPosition,
    ...insights,
  };
}

async function loadWaitlistPotentialSelection(input: {
  waitlistId: number | null;
  sessionId: number;
  leagueId: number;
  currentLeagueRosterIds: ReadonlySet<number>;
}): Promise<Array<{ memberId: number; waitlistPosition: number }>> {
  if (input.waitlistId == null) return [];

  const { entries } = await loadRenderedWaitlistOrder(input.waitlistId);
  if (entries.length === 0) return [];

  const { db, schema } = getDrizzleDb();
  const entryRows = await db
    .select({
      id: schema.waitlistEntries.id,
      desiredLeagueCount: schema.waitlistEntries.desired_league_count,
    })
    .from(schema.waitlistEntries)
    .where(
      inArray(
        schema.waitlistEntries.id,
        entries.map((entry) => entry.id),
      ),
    );
  const desiredByEntryId = new Map(entryRows.map((row) => [row.id, row.desiredLeagueCount ?? null]));
  const memberIds = [...new Set(entries.flatMap((entry) => entry.rosterMemberIds))];
  const [rosteredLeagueCountByMemberId, desiredLeagueCountByMemberId, registeredForLeagueMemberIds] =
    await Promise.all([
      loadPermanentSessionRosterCounts(input.sessionId, memberIds),
      loadDesiredLeagueCountByMemberId(input.sessionId, memberIds),
      loadSubmittedMemberIdsListingLeague(input.sessionId, input.leagueId),
    ]);

  return selectTopWaitlistPotentialMembers({
    entries: entries.map((entry) => ({
      memberIds: entry.rosterMemberIds,
      desiredLeagueCount: desiredByEntryId.get(entry.id) ?? null,
    })),
    rosteredLeagueCountByMemberId,
    desiredLeagueCountByMemberId,
    currentLeagueRosterIds: input.currentLeagueRosterIds,
    registeredForLeagueMemberIds: new Set(registeredForLeagueMemberIds),
  });
}

async function loadPermanentSessionRosterCounts(
  sessionId: number,
  memberIds: number[],
): Promise<Map<number, number>> {
  const counts = new Map<number, number>();
  if (memberIds.length === 0) return counts;
  const { db, schema } = getDrizzleDb();
  const rows = await db
    .select({
      memberId: schema.leagueRoster.member_id,
      leagueId: schema.leagueRoster.league_id,
    })
    .from(schema.leagueRoster)
    .innerJoin(schema.leagues, eq(schema.leagueRoster.league_id, schema.leagues.id))
    .where(
      and(
        eq(schema.leagues.session_id, sessionId),
        inArray(schema.leagueRoster.member_id, memberIds),
        eq(schema.leagueRoster.is_temporary_sabbatical_fill, 0),
      ),
    );
  for (const row of rows) {
    counts.set(row.memberId, (counts.get(row.memberId) ?? 0) + 1);
  }
  return counts;
}

async function loadDesiredLeagueCountByMemberId(
  sessionId: number,
  memberIds: number[],
): Promise<Map<number, number | null>> {
  const desiredByMemberId = new Map<number, number | null>();
  if (memberIds.length === 0) return desiredByMemberId;
  const { db, schema } = getDrizzleDb();
  const rows = await db
    .select({
      memberId: schema.curlingRegistrations.curler_member_id,
      status: schema.curlingRegistrations.status,
      desiredLeagueCount: schema.curlingRegistrations.desired_league_count,
      updatedAt: schema.curlingRegistrations.updated_at,
    })
    .from(schema.curlingRegistrations)
    .where(
      and(
        eq(schema.curlingRegistrations.session_id, sessionId),
        inArray(schema.curlingRegistrations.curler_member_id, memberIds),
      ),
    )
    .orderBy(desc(schema.curlingRegistrations.updated_at));

  for (const row of rows) {
    if (row.memberId == null) continue;
    if (!isSubmittedCurlerRegistrationStatus(row.status)) continue;
    if (desiredByMemberId.has(row.memberId)) continue;
    desiredByMemberId.set(row.memberId, row.desiredLeagueCount ?? null);
  }
  return desiredByMemberId;
}

async function loadSubmittedMemberIdsListingLeague(sessionId: number, leagueId: number): Promise<number[]> {
  const { db, schema } = getDrizzleDb();
  const registrationRows = await db
    .select({
      id: schema.curlingRegistrations.id,
      memberId: schema.curlingRegistrations.curler_member_id,
      status: schema.curlingRegistrations.status,
      updatedAt: schema.curlingRegistrations.updated_at,
    })
    .from(schema.curlingRegistrations)
    .where(eq(schema.curlingRegistrations.session_id, sessionId))
    .orderBy(desc(schema.curlingRegistrations.updated_at));

  const registrationIdByMemberId = new Map<number, number>();
  for (const row of registrationRows) {
    if (row.memberId == null) continue;
    if (!isSubmittedCurlerRegistrationStatus(row.status)) continue;
    if (registrationIdByMemberId.has(row.memberId)) continue;
    registrationIdByMemberId.set(row.memberId, row.id);
  }

  const registrationIds = [...registrationIdByMemberId.values()];
  if (registrationIds.length === 0) return [];

  const priorityRows = await db
    .select({
      registrationId: schema.registrationLeaguePriorities.registration_id,
    })
    .from(schema.registrationLeaguePriorities)
    .where(
      and(
        inArray(schema.registrationLeaguePriorities.registration_id, registrationIds),
        eq(schema.registrationLeaguePriorities.league_id, leagueId),
      ),
    );
  const listedRegistrationIds = new Set(priorityRows.map((row) => row.registrationId));
  return [...registrationIdByMemberId.entries()]
    .filter(([, registrationId]) => listedRegistrationIds.has(registrationId))
    .map(([memberId]) => memberId);
}

async function loadTuesdayPlayInMemberIds(sessionId: number, memberIds: number[]): Promise<Set<number>> {
  const playInMemberIds = new Set<number>();
  if (memberIds.length === 0) return playInMemberIds;

  const { db, schema } = getDrizzleDb();
  const sessionLeagues = await db
    .select({
      id: schema.leagues.id,
      isPlayInBased: schema.leagues.is_play_in_based,
    })
    .from(schema.leagues)
    .where(eq(schema.leagues.session_id, sessionId));
  const playInLeagueIds = sessionLeagues.filter((league) => isTuesdayEveningLeague(league)).map((league) => league.id);
  if (playInLeagueIds.length === 0) return playInMemberIds;

  const teams = await db
    .select({
      id: schema.leagueEntryTeams.id,
      status: schema.leagueEntryTeams.status,
    })
    .from(schema.leagueEntryTeams)
    .where(inArray(schema.leagueEntryTeams.league_id, playInLeagueIds));
  const playdownTeamIds = teams.filter((team) => isTuesdayPlaydownTeam({ status: team.status })).map((team) => team.id);
  if (playdownTeamIds.length === 0) return playInMemberIds;

  const memberIdSet = new Set(memberIds);
  const teamMembers = await db
    .select({ memberId: schema.leagueEntryTeamMembers.member_id })
    .from(schema.leagueEntryTeamMembers)
    .where(inArray(schema.leagueEntryTeamMembers.entry_team_id, playdownTeamIds));
  for (const row of teamMembers) {
    if (row.memberId != null && memberIdSet.has(row.memberId)) playInMemberIds.add(row.memberId);
  }
  return playInMemberIds;
}
