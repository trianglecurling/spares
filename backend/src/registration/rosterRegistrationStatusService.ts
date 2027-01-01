import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import { isSubmittedCurlerRegistrationStatus } from './registrationDraftProgress.js';
import {
  asPriorityLeague,
  evaluateGuaranteeLabels,
  rosterStatusForLeague,
  type RosterRegistrationStatus,
} from './registrationPriorityLabels.js';
import type { LeaguePriorityInput } from './registrationContext.js';
import { resolveSubmittedRegistrationState } from './registrationMembershipPaymentService.js';
import { getScheduleRegistrationWindow } from './registrationShellService.js';
import { parseTeamRosterPlacements } from './waitlistTeamRoster.js';
import type { PriorityLabelMode } from './leaguePriorityRules.js';
import { isPermanentRosterSeat } from './permanentRosterSeat.js';

export type { RosterRegistrationStatus };

type DrizzleBundle = ReturnType<typeof getDrizzleDb>;

function rosterLabelMode(state: 'closed' | 'priority' | 'open'): PriorityLabelMode {
  return state === 'open' ? 'open' : 'priority';
}

/**
 * Derived registration guarantee labels for roster members, keyed by member id.
 * Members without a submitted session registration that lists this league are omitted.
 *
 * Labels use the registration window at submit time, so a priority returner
 * keeps Guaranteed return after the session moves to open registration.
 * Temporary sabbatical-fill seats from the predecessor league do not count as
 * return participation.
 */
export async function loadRosterRegistrationStatuses(
  leagueId: number,
  memberIds: number[],
): Promise<Map<number, RosterRegistrationStatus>> {
  const result = new Map<number, RosterRegistrationStatus>();
  if (memberIds.length === 0) return result;

  const { db, schema } = getDrizzleDb();
  const [league] = await db
    .select({
      id: schema.leagues.id,
      sessionId: schema.leagues.session_id,
    })
    .from(schema.leagues)
    .where(eq(schema.leagues.id, leagueId))
    .limit(1);
  if (!league?.sessionId) return result;

  const [session] = await db
    .select({
      id: schema.curlingSessions.id,
      seasonId: schema.curlingSessions.season_id,
    })
    .from(schema.curlingSessions)
    .where(eq(schema.curlingSessions.id, league.sessionId))
    .limit(1);
  if (!session) return result;

  const window = await getScheduleRegistrationWindow(session.seasonId, session.id);
  const liveWindowState = window?.state ?? 'closed';
  const transitions = await db
    .select({
      state: schema.registrationStateTransitions.state,
      effectiveAt: schema.registrationStateTransitions.effective_at,
    })
    .from(schema.registrationStateTransitions)
    .where(
      and(
        eq(schema.registrationStateTransitions.season_id, session.seasonId),
        eq(schema.registrationStateTransitions.session_id, session.id),
      ),
    );

  const leaguesUnsorted = await db
    .select({
      id: schema.leagues.id,
      predecessor_league_id: schema.leagues.predecessor_league_id,
      league_type: schema.leagues.league_type,
      format: schema.leagues.format,
      waitlist_id: schema.leagues.waitlist_id,
      is_play_in_based: schema.leagues.is_play_in_based,
      exempt_from_return_quota: schema.leagues.exempt_from_return_quota,
      registration_fee_minor: schema.leagues.registration_fee_minor,
    })
    .from(schema.leagues)
    .where(eq(schema.leagues.session_id, session.id));

  const leaguesById = new Map(
    leaguesUnsorted.map((row) => [
      row.id,
      {
        id: row.id,
        predecessorLeagueId: row.predecessor_league_id,
        league: asPriorityLeague(row),
      },
    ]),
  );

  const registrationsByMemberId = await loadSubmittedRegistrationsByMemberId(db, schema, session.id, memberIds);
  const registrationIds = [...registrationsByMemberId.values()].map((row) => row.id);
  if (registrationIds.length === 0) return result;

  const prioritiesByRegistrationId = new Map<number, LeaguePriorityInput[]>();
  const priorityRows = await db
    .select({
      registrationId: schema.registrationLeaguePriorities.registration_id,
      leagueId: schema.registrationLeaguePriorities.league_id,
      priorityRank: schema.registrationLeaguePriorities.priority_rank,
      byotTeammateText: schema.registrationLeaguePriorities.byot_teammate_text,
      teamRosterPlacements: schema.registrationLeaguePriorities.team_roster_placements,
    })
    .from(schema.registrationLeaguePriorities)
    .where(inArray(schema.registrationLeaguePriorities.registration_id, registrationIds));
  for (const row of priorityRows) {
    const list = prioritiesByRegistrationId.get(row.registrationId) ?? [];
    list.push({
      leagueId: row.leagueId,
      priorityRank: row.priorityRank,
      byotTeammateText: row.byotTeammateText,
      teamRosterPlacements: parseTeamRosterPlacements(row.teamRosterPlacements),
    });
    prioritiesByRegistrationId.set(row.registrationId, list);
  }
  for (const list of prioritiesByRegistrationId.values()) {
    list.sort((a, b) => a.priorityRank - b.priorityRank);
  }

  const membersWithPriorities = [...registrationsByMemberId.entries()].filter(([, registration]) => {
    const priorities = prioritiesByRegistrationId.get(registration.id) ?? [];
    return priorities.some((priority) => priority.leagueId === leagueId);
  });
  const memberIdsToEvaluate = membersWithPriorities.map(([memberId]) => memberId);
  if (memberIdsToEvaluate.length === 0) return result;

  const lifetimeMemberIds = new Set<number>();
  const memberRows = await db
    .select({
      id: schema.members.id,
      lifetimeMember: schema.members.lifetime_member,
    })
    .from(schema.members)
    .where(inArray(schema.members.id, memberIdsToEvaluate));
  for (const row of memberRows) {
    if (row.lifetimeMember === 1) lifetimeMemberIds.add(row.id);
  }

  const participatedByMemberId = new Map<number, Set<number>>();
  const participationRows = await db
    .select({
      memberId: schema.leagueRoster.member_id,
      leagueId: schema.leagueRoster.league_id,
      isTemporarySabbaticalFill: schema.leagueRoster.is_temporary_sabbatical_fill,
    })
    .from(schema.leagueRoster)
    .where(inArray(schema.leagueRoster.member_id, memberIdsToEvaluate));
  for (const row of participationRows) {
    if (!isPermanentRosterSeat(row.isTemporarySabbaticalFill)) continue;
    const set = participatedByMemberId.get(row.memberId) ?? new Set<number>();
    set.add(row.leagueId);
    participatedByMemberId.set(row.memberId, set);
  }

  const sabbaticalsByMemberId = new Map<
    number,
    Array<{ originalLeagueId: number | null; currentLeagueId: number | null; status: string }>
  >();
  const sabbaticalRows = await db
    .select({
      memberId: schema.curlingLeagueSabbaticals.member_id,
      partnerMemberId: schema.curlingLeagueSabbaticals.partner_member_id,
      originalLeagueId: schema.curlingLeagueSabbaticals.original_league_id,
      currentLeagueId: schema.curlingLeagueSabbaticals.current_league_id,
      status: schema.curlingLeagueSabbaticals.status,
    })
    .from(schema.curlingLeagueSabbaticals)
    .where(
      or(
        inArray(schema.curlingLeagueSabbaticals.member_id, memberIdsToEvaluate),
        inArray(schema.curlingLeagueSabbaticals.partner_member_id, memberIdsToEvaluate),
      ),
    );
  for (const row of sabbaticalRows) {
    const entry = {
      originalLeagueId: row.originalLeagueId,
      currentLeagueId: row.currentLeagueId,
      status: row.status,
    };
    const list = sabbaticalsByMemberId.get(row.memberId) ?? [];
    list.push(entry);
    sabbaticalsByMemberId.set(row.memberId, list);
    if (row.partnerMemberId != null) {
      const partnerList = sabbaticalsByMemberId.get(row.partnerMemberId) ?? [];
      partnerList.push(entry);
      sabbaticalsByMemberId.set(row.partnerMemberId, partnerList);
    }
  }

  const predecessorIds = [
    ...new Set(leaguesUnsorted.map((row) => row.predecessor_league_id).filter((id): id is number => id != null)),
  ];
  const returnEligibleMemberIdsByLeagueId = new Map<number, Set<number>>();
  if (predecessorIds.length > 0) {
    const eligibleRows = await db
      .select({
        memberId: schema.leagueRoster.member_id,
        predecessorLeagueId: schema.leagueRoster.league_id,
        isTemporarySabbaticalFill: schema.leagueRoster.is_temporary_sabbatical_fill,
      })
      .from(schema.leagueRoster)
      .where(inArray(schema.leagueRoster.league_id, predecessorIds));
    const membersByPredecessorId = new Map<number, Set<number>>();
    const temporaryFillKeys = new Set<string>();
    for (const row of eligibleRows) {
      if (!isPermanentRosterSeat(row.isTemporarySabbaticalFill)) {
        temporaryFillKeys.add(`${row.predecessorLeagueId}:${row.memberId}`);
        continue;
      }
      const set = membersByPredecessorId.get(row.predecessorLeagueId) ?? new Set<number>();
      set.add(row.memberId);
      membersByPredecessorId.set(row.predecessorLeagueId, set);
    }
    const teamMemberRows = await db
      .select({
        memberId: schema.teamMembers.member_id,
        predecessorLeagueId: schema.leagueTeams.league_id,
      })
      .from(schema.teamMembers)
      .innerJoin(schema.leagueTeams, eq(schema.teamMembers.team_id, schema.leagueTeams.id))
      .where(inArray(schema.leagueTeams.league_id, predecessorIds));
    for (const row of teamMemberRows) {
      if (temporaryFillKeys.has(`${row.predecessorLeagueId}:${row.memberId}`)) continue;
      const set = membersByPredecessorId.get(row.predecessorLeagueId) ?? new Set<number>();
      set.add(row.memberId);
      membersByPredecessorId.set(row.predecessorLeagueId, set);
    }
    for (const row of leaguesUnsorted) {
      if (row.predecessor_league_id == null) continue;
      returnEligibleMemberIdsByLeagueId.set(
        row.id,
        new Set(membersByPredecessorId.get(row.predecessor_league_id) ?? []),
      );
    }
  }

  for (const [memberId, registration] of membersWithPriorities) {
    const priorities = prioritiesByRegistrationId.get(registration.id) ?? [];
    const submittedState = resolveSubmittedRegistrationState({
      submittedAt: registration.submittedAt,
      liveWindowState,
      transitions,
      hasSpecialLink: registration.specialLinkId != null,
    });
    const labels = evaluateGuaranteeLabels({
      priorities,
      desiredLeagueCount: registration.desiredLeagueCount,
      mode: rosterLabelMode(submittedState),
      memberId,
      isReturningMember: registration.returningMemberAnswer === 1,
      isLifetimeMember: lifetimeMemberIds.has(memberId),
      participatedLeagueIds: participatedByMemberId.get(memberId) ?? new Set(),
      sabbaticals: sabbaticalsByMemberId.get(memberId) ?? [],
      leaguesById,
      returnEligibleMemberIdsByLeagueId,
    });
    const status = rosterStatusForLeague(leagueId, priorities, labels);
    if (status) result.set(memberId, status);
  }

  return result;
}

type SubmittedRegistrationRow = {
  id: number;
  desiredLeagueCount: number | null;
  returningMemberAnswer: number | null;
  submittedAt: Date | string | null;
  specialLinkId: number | null;
};

async function loadSubmittedRegistrationsByMemberId(
  db: DrizzleBundle['db'],
  schema: DrizzleBundle['schema'],
  sessionId: number,
  memberIds: number[],
): Promise<Map<number, SubmittedRegistrationRow>> {
  const registrationsByMemberId = new Map<number, SubmittedRegistrationRow>();
  if (memberIds.length === 0) return registrationsByMemberId;

  const registrationRows = await db
    .select({
      id: schema.curlingRegistrations.id,
      curlerMemberId: schema.curlingRegistrations.curler_member_id,
      status: schema.curlingRegistrations.status,
      updatedAt: schema.curlingRegistrations.updated_at,
      desiredLeagueCount: schema.curlingRegistrations.desired_league_count,
      returningMemberAnswer: schema.curlingRegistrations.returning_member_answer,
      submittedAt: schema.curlingRegistrations.submitted_at,
      specialLinkId: schema.curlingRegistrations.special_link_id,
    })
    .from(schema.curlingRegistrations)
    .where(
      and(
        eq(schema.curlingRegistrations.session_id, sessionId),
        inArray(schema.curlingRegistrations.curler_member_id, memberIds),
      ),
    )
    .orderBy(desc(schema.curlingRegistrations.updated_at));

  for (const row of registrationRows) {
    if (row.curlerMemberId == null) continue;
    if (!isSubmittedCurlerRegistrationStatus(row.status)) continue;
    if (registrationsByMemberId.has(row.curlerMemberId)) continue;
    registrationsByMemberId.set(row.curlerMemberId, {
      id: row.id,
      desiredLeagueCount: row.desiredLeagueCount,
      returningMemberAnswer: row.returningMemberAnswer,
      submittedAt: row.submittedAt ?? null,
      specialLinkId: row.specialLinkId ?? null,
    });
  }
  return registrationsByMemberId;
}
