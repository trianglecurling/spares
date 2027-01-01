import { and, desc, eq, inArray } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import { isSubmittedCurlerRegistrationStatus } from './registrationDraftProgress.js';
import { evaluateLeaguePriorities } from './leaguePriorityEvaluation.js';
import { removeMembersFromLeagueRoster } from './leagueRosterRemoval.js';
import {
  buildRegistrationContextForDraft,
  persistRegistrationWaitlists,
} from './registrationMembershipPaymentService.js';
import { isPermanentRosterSeat } from './permanentRosterSeat.js';

export type PriorityRosterRepairPlan = {
  sessionId: number;
  fallbackRemovals: Array<{ leagueId: number; leagueName: string; memberId: number; placementType: string | null }>;
  temporaryFillRemovals: Array<{ leagueId: number; leagueName: string; memberId: number; placementType: string | null }>;
  waitlistAdds: Array<{ leagueId: number; leagueName: string; memberId: number; registrationId: number }>;
};

export async function planPriorityRosterRepair(sessionId: number): Promise<PriorityRosterRepairPlan> {
  const { db, schema } = getDrizzleDb();
  const leagues = await db
    .select({
      id: schema.leagues.id,
      name: schema.leagues.name,
      predecessorLeagueId: schema.leagues.predecessor_league_id,
      waitlistId: schema.leagues.waitlist_id,
    })
    .from(schema.leagues)
    .where(eq(schema.leagues.session_id, sessionId));
  const leagueById = new Map(leagues.map((league) => [league.id, league]));
  const leagueIds = leagues.map((league) => league.id);
  if (leagueIds.length === 0) {
    return { sessionId, fallbackRemovals: [], temporaryFillRemovals: [], waitlistAdds: [] };
  }

  const rosterRows = await db
    .select({
      leagueId: schema.leagueRoster.league_id,
      memberId: schema.leagueRoster.member_id,
      placementType: schema.leagueRoster.placement_type,
    })
    .from(schema.leagueRoster)
    .where(inArray(schema.leagueRoster.league_id, leagueIds));

  const predecessorIds = [...new Set(leagues.map((league) => league.predecessorLeagueId).filter((id): id is number => id != null))];
  const predecessorRows =
    predecessorIds.length === 0
      ? []
      : await db
          .select({
            leagueId: schema.leagueRoster.league_id,
            memberId: schema.leagueRoster.member_id,
            isTemporarySabbaticalFill: schema.leagueRoster.is_temporary_sabbatical_fill,
          })
          .from(schema.leagueRoster)
          .where(inArray(schema.leagueRoster.league_id, predecessorIds));
  const temporaryFillKeys = new Set(
    predecessorRows
      .filter((row) => !isPermanentRosterSeat(row.isTemporarySabbaticalFill))
      .map((row) => `${row.leagueId}:${row.memberId}`),
  );

  const fallbackRemovals = rosterRows
    .filter((row) => row.placementType === 'guaranteed_fallback')
    .map((row) => ({
      leagueId: row.leagueId,
      leagueName: leagueById.get(row.leagueId)?.name ?? String(row.leagueId),
      memberId: row.memberId,
      placementType: row.placementType,
    }));

  const temporaryFillRemovals = rosterRows
    .filter((row) => {
      const predecessorLeagueId = leagueById.get(row.leagueId)?.predecessorLeagueId;
      return predecessorLeagueId != null && temporaryFillKeys.has(`${predecessorLeagueId}:${row.memberId}`);
    })
    .map((row) => ({
      leagueId: row.leagueId,
      leagueName: leagueById.get(row.leagueId)?.name ?? String(row.leagueId),
      memberId: row.memberId,
      placementType: row.placementType,
    }));

  const waitlistAdds: PriorityRosterRepairPlan['waitlistAdds'] = [];
  const temporaryFillMemberIds = [...new Set(temporaryFillRemovals.map((row) => row.memberId))];
  if (temporaryFillMemberIds.length > 0) {
    const registrations = await db
      .select({
        id: schema.curlingRegistrations.id,
        memberId: schema.curlingRegistrations.curler_member_id,
        status: schema.curlingRegistrations.status,
      })
      .from(schema.curlingRegistrations)
      .where(
        and(
          eq(schema.curlingRegistrations.session_id, sessionId),
          inArray(schema.curlingRegistrations.curler_member_id, temporaryFillMemberIds),
        ),
      )
      .orderBy(desc(schema.curlingRegistrations.updated_at));
    const registrationByMemberId = new Map<number, number>();
    for (const registration of registrations) {
      if (registration.memberId == null) continue;
      if (!isSubmittedCurlerRegistrationStatus(registration.status)) continue;
      if (!registrationByMemberId.has(registration.memberId)) {
        registrationByMemberId.set(registration.memberId, registration.id);
      }
    }

    for (const removal of temporaryFillRemovals) {
      const registrationId = registrationByMemberId.get(removal.memberId);
      if (registrationId == null) continue;
      waitlistAdds.push({
        leagueId: removal.leagueId,
        leagueName: removal.leagueName,
        memberId: removal.memberId,
        registrationId,
      });
    }
  }

  return { sessionId, fallbackRemovals, temporaryFillRemovals, waitlistAdds };
}

export async function applyPriorityRosterRepair(sessionId: number): Promise<PriorityRosterRepairPlan> {
  const plan = await planPriorityRosterRepair(sessionId);
  const removalsByLeague = new Map<number, Set<number>>();
  for (const row of [...plan.fallbackRemovals, ...plan.temporaryFillRemovals]) {
    const members = removalsByLeague.get(row.leagueId) ?? new Set<number>();
    members.add(row.memberId);
    removalsByLeague.set(row.leagueId, members);
  }

  const { db } = getDrizzleDb();
  await db.transaction(async (tx) => {
    for (const [leagueId, memberIds] of removalsByLeague) {
      await removeMembersFromLeagueRoster({ executor: tx, leagueId, memberIds: [...memberIds] });
    }
  });

  const waitlistRegistrationIds = [...new Set(plan.waitlistAdds.map((row) => row.registrationId))];
  for (const registrationId of waitlistRegistrationIds) {
    const context = await buildRegistrationContextForDraft(registrationId);
    const evaluation = evaluateLeaguePriorities(context);
    const memberId = context.registrant.memberId;
    if (memberId == null) continue;
    await db.transaction(async (tx) => {
      await persistRegistrationWaitlists({
        tx,
        registrationId,
        actorMemberId: memberId,
        curlerMemberId: memberId,
        context,
        evaluation,
      });
    });
  }

  return plan;
}
