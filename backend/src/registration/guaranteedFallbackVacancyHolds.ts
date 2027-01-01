import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import { isSubmittedCurlerRegistrationStatus } from './registrationDraftProgress.js';
import type { EarmarkedDemandListing } from './leagueVacancyDemand.js';
import {
  asPriorityLeague,
  evaluateGuaranteeLabels,
} from './registrationPriorityLabels.js';
import type { LeaguePriorityInput } from './registrationContext.js';
import { getScheduleRegistrationWindow } from './registrationShellService.js';
import { parseTeamRosterPlacements } from './waitlistTeamRoster.js';
import { isPermanentRosterSeat } from './permanentRosterSeat.js';
import type { PriorityLabelMode } from './leaguePriorityRules.js';

function rosterLabelMode(state: 'closed' | 'priority' | 'open'): PriorityLabelMode {
  return state === 'open' ? 'open' : 'priority';
}

/**
 * Marks unrostered guaranteed-fallback listings so vacancy math still reserves
 * those seats after fallbacks stay off the roster.
 */
export async function markGuaranteedFallbackVacancyHolds(listings: EarmarkedDemandListing[]): Promise<void> {
  if (listings.length === 0) return;

  const { db, schema } = getDrizzleDb();
  const leagueIds = [...new Set(listings.map((listing) => listing.leagueId))];
  const leagueRows = await db
    .select({
      id: schema.leagues.id,
      sessionId: schema.leagues.session_id,
    })
    .from(schema.leagues)
    .where(inArray(schema.leagues.id, leagueIds));
  const sessionIds = [...new Set(leagueRows.map((row) => row.sessionId).filter((id): id is number => id != null))];

  const fallbackKeys = new Set<string>();
  for (const sessionId of sessionIds) {
    for (const key of await fallbackHoldKeysForSession(sessionId, listings)) {
      fallbackKeys.add(key);
    }
  }

  for (const listing of listings) {
    if (fallbackKeys.has(`${listing.registrationId}:${listing.leagueId}`)) {
      listing.holdsRegardlessOfDesiredCount = true;
    }
  }
}

async function fallbackHoldKeysForSession(
  sessionId: number,
  listings: EarmarkedDemandListing[],
): Promise<string[]> {
  const { db, schema } = getDrizzleDb();
  const [session] = await db
    .select({
      id: schema.curlingSessions.id,
      seasonId: schema.curlingSessions.season_id,
    })
    .from(schema.curlingSessions)
    .where(eq(schema.curlingSessions.id, sessionId))
    .limit(1);
  if (!session) return [];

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
  const sessionLeagueIds = new Set(leaguesUnsorted.map((row) => row.id));
  const sessionListings = listings.filter((listing) => sessionLeagueIds.has(listing.leagueId));
  if (sessionListings.length === 0) return [];

  const registrationIds = [...new Set(sessionListings.map((listing) => listing.registrationId))];
  const registrationRows = await db
    .select({
      id: schema.curlingRegistrations.id,
      memberId: schema.curlingRegistrations.curler_member_id,
      status: schema.curlingRegistrations.status,
      desiredLeagueCount: schema.curlingRegistrations.desired_league_count,
      returningMemberAnswer: schema.curlingRegistrations.returning_member_answer,
      submittedAt: schema.curlingRegistrations.submitted_at,
      specialLinkId: schema.curlingRegistrations.special_link_id,
      updatedAt: schema.curlingRegistrations.updated_at,
    })
    .from(schema.curlingRegistrations)
    .where(inArray(schema.curlingRegistrations.id, registrationIds))
    .orderBy(desc(schema.curlingRegistrations.updated_at));

  const registrations = registrationRows.filter(
    (row) => row.status !== 'cancelled' && (row.memberId == null || isSubmittedCurlerRegistrationStatus(row.status) || row.submittedAt == null),
  );
  if (registrations.length === 0) return [];

  const memberIds = [...new Set(registrations.map((row) => row.memberId).filter((id): id is number => id != null))];
  const lifetimeMemberIds = new Set<number>();
  if (memberIds.length > 0) {
    const memberRows = await db
      .select({
        id: schema.members.id,
        lifetimeMember: schema.members.lifetime_member,
      })
      .from(schema.members)
      .where(inArray(schema.members.id, memberIds));
    for (const row of memberRows) {
      if (row.lifetimeMember === 1) lifetimeMemberIds.add(row.id);
    }
  }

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
    .where(inArray(schema.registrationLeaguePriorities.registration_id, registrations.map((row) => row.id)));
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

  const participatedByMemberId = new Map<number, Set<number>>();
  if (memberIds.length > 0) {
    const participationRows = await db
      .select({
        memberId: schema.leagueRoster.member_id,
        leagueId: schema.leagueRoster.league_id,
        isTemporarySabbaticalFill: schema.leagueRoster.is_temporary_sabbatical_fill,
      })
      .from(schema.leagueRoster)
      .where(inArray(schema.leagueRoster.member_id, memberIds));
    for (const row of participationRows) {
      if (!isPermanentRosterSeat(row.isTemporarySabbaticalFill)) continue;
      const set = participatedByMemberId.get(row.memberId) ?? new Set<number>();
      set.add(row.leagueId);
      participatedByMemberId.set(row.memberId, set);
    }
  }

  const sabbaticalsByMemberId = new Map<
    number,
    Array<{ originalLeagueId: number | null; currentLeagueId: number | null; status: string }>
  >();
  if (memberIds.length > 0) {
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
          inArray(schema.curlingLeagueSabbaticals.member_id, memberIds),
          inArray(schema.curlingLeagueSabbaticals.partner_member_id, memberIds),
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

  const { resolveSubmittedRegistrationState } = await import('./registrationMembershipPaymentService.js');
  const keys: string[] = [];
  for (const registration of registrations) {
    if (registration.memberId == null) continue;
    const priorities = prioritiesByRegistrationId.get(registration.id) ?? [];
    if (priorities.length === 0) continue;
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
      memberId: registration.memberId,
      isReturningMember: registration.returningMemberAnswer === 1,
      isLifetimeMember: lifetimeMemberIds.has(registration.memberId),
      participatedLeagueIds: participatedByMemberId.get(registration.memberId) ?? new Set(),
      sabbaticals: sabbaticalsByMemberId.get(registration.memberId) ?? [],
      leaguesById,
      returnEligibleMemberIdsByLeagueId,
    });
    for (const [leagueId, label] of labels) {
      if (label === 'guaranteed_fallback') keys.push(`${registration.id}:${leagueId}`);
    }
  }
  return keys;
}
