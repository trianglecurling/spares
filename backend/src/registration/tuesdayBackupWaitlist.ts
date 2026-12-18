import { and, eq, isNotNull, or, sql } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import { getDatabaseConfig } from '../db/config.js';
import {
  isActiveWaitlistEntry,
  type LeagueConfig,
  type LeaguePriorityInput,
  type RegistrationContext,
} from './registrationContext.js';
import type { LeaguePriorityEvaluation } from './leaguePriorityEvaluation.js';
import { validateWaitlistEligibility } from './registrationEligibility.js';
import { memberWaitlistExperienceEvaluation } from './memberWaitlistJoinService.js';
import {
  loadByotWaitlistIds,
  sortMemberWaitlistPriorityEntries,
  type MemberWaitlistPrioritySortKey,
} from './memberWaitlistOrder.js';
import { clampWaitlistPreferenceOrder } from './waitlistPreferenceOrder.js';
import { getWaitlistQueuePosition, insertWaitlistAuditEvent } from './waitlistAudit.js';
import { assignWaitlistJoinOrder, isLifetimeWaitlistMember } from './waitlistQueueService.js';
import { waitlistEntryIncludesMember } from './waitlistMemberMembership.js';
import { loadMembersRosteredForWaitlist } from './waitlistRosterExclusion.js';

export function hasTuesdayEveningSelected(
  priorities: LeaguePriorityInput[],
  leagues: Record<number, LeagueConfig>,
): boolean {
  return priorities.some((priority) => leagues[priority.leagueId]?.isPlayInBased === true);
}

/**
 * Places `targetWaitlistId` at #1 priority while preserving the relative order of
 * all other entries (and respecting team-above-individual clamping).
 */
export function promoteBackupWaitlistOrder<T extends MemberWaitlistPrioritySortKey & { waitlistId: number }>(
  entries: T[],
  targetWaitlistId: number,
  byotWaitlistIds: ReadonlySet<number>,
): Array<{ id: number; waitlistId: number; priorityRank: number }> {
  const sorted = sortMemberWaitlistPriorityEntries(entries);
  const target = sorted.find((entry) => entry.waitlistId === targetWaitlistId);
  const rest = sorted.filter((entry) => entry.waitlistId !== targetWaitlistId);
  const reordered = target ? [target, ...rest] : sorted;
  const clamped = clampWaitlistPreferenceOrder(
    reordered.map((entry) => ({
      ...entry,
      requiresByotRoster: byotWaitlistIds.has(entry.waitlistId),
    })),
  );
  return clamped.map((entry, index) => ({
    id: entry.id,
    waitlistId: entry.waitlistId,
    priorityRank: index + 1,
  }));
}

function isConfirmedPriorityLabel(label: string | undefined): boolean {
  return label === 'guaranteed_return' || label === 'guaranteed_fallback' || label === 'available';
}

export async function validateTuesdayBackupWaitlistSelection(input: {
  tuesdayBackupWaitlistId: number;
  context: RegistrationContext;
  evaluation: LeaguePriorityEvaluation;
  curlerMemberId: number | null;
}): Promise<string | null> {
  const matchingLeagues = Object.values(input.context.leagues).filter(
    (league) =>
      league.allowsWaitlist &&
      league.waitlistId === input.tuesdayBackupWaitlistId &&
      !league.isPlayInBased &&
      !league.isJuniorRecreational,
  );
  const targetLeague = matchingLeagues[0];
  if (!targetLeague) {
    return 'Selected backup waitlist is not available for this session.';
  }

  const evaluationEntry = input.evaluation.entries.find((entry) => entry.leagueId === targetLeague.id);
  if (isConfirmedPriorityLabel(evaluationEntry?.label)) {
    return `You already have a confirmed spot in ${targetLeague.name}, so it cannot be your backup waitlist.`;
  }

  const alreadyOnWaitlist = input.context.existingWaitlistEntries.some(
    (entry) => entry.waitlistId === input.tuesdayBackupWaitlistId && isActiveWaitlistEntry(entry),
  );
  if (alreadyOnWaitlist) {
    return null;
  }

  if (targetLeague.leagueType === 'bring_your_own_team') {
    const listedWithRoster = input.context.priorities.some(
      (priority) =>
        priority.leagueId === targetLeague.id &&
        ((priority.teamRosterPlacements?.length ?? 0) > 0 || Boolean(priority.byotTeammateText?.trim())),
    );
    if (!listedWithRoster) {
      return `${targetLeague.name} requires a team roster to join its waitlist. Choose an individual league or a waitlist you are already on.`;
    }
  }

  if (input.curlerMemberId != null) {
    const rostered = await loadMembersRosteredForWaitlist({
      waitlistId: input.tuesdayBackupWaitlistId,
      memberIds: [input.curlerMemberId],
    });
    if (rostered.size > 0) {
      return `You are already on the roster for ${targetLeague.name}.`;
    }
  }

  const eligibility = validateWaitlistEligibility(input.context, targetLeague);
  const experience = memberWaitlistExperienceEvaluation(input.context, targetLeague);
  const blocking = [
    ...eligibility.blockingErrors
      .filter((error) => error.code !== 'registration_closed' && error.code !== 'insufficient_experience')
      .map((error) => error.message),
    ...experience.blockingExperienceErrors.map((error) => error.message),
  ];
  if (blocking.length > 0) {
    return blocking[0] ?? 'You are not eligible to join the selected backup waitlist.';
  }

  return null;
}

function timestampColumnValue(value: Date): never {
  return (getDatabaseConfig()?.type === 'postgres' ? value : value.toISOString()) as never;
}

function backupPositionSortKey(registrationId: number, leagueId: number): string {
  return `${Date.now().toString().padStart(13, '0')}:${registrationId}:${leagueId}:backup`;
}

/**
 * Ensures the curler has an active entry on their chosen Tuesday Evening backup
 * waitlist (joining them if not already on it) and updates their waitlist
 * priority order so it is #1 (moving other active waitlists down).
 */
export async function persistTuesdayBackupWaitlist(input: {
  tx: any;
  registrationId: number;
  actorMemberId: number;
  curlerMemberId: number;
  context: RegistrationContext;
  evaluation: LeaguePriorityEvaluation;
  tuesdayBackupWaitlistId: number | null;
  notifications?: Array<{
    entryId: number;
    waitlistId: number;
    leagueId: number;
    priorityRank: number;
  }>;
}): Promise<void> {
  if (input.tuesdayBackupWaitlistId == null) return;
  if (!hasTuesdayEveningSelected(input.context.priorities, input.context.leagues)) return;

  const targetLeague = Object.values(input.context.leagues).find(
    (league) =>
      league.allowsWaitlist &&
      league.waitlistId === input.tuesdayBackupWaitlistId &&
      !league.isPlayInBased &&
      !league.isJuniorRecreational,
  );
  if (!targetLeague) return;

  const evaluationEntry = input.evaluation.entries.find((entry) => entry.leagueId === targetLeague.id);
  if (isConfirmedPriorityLabel(evaluationEntry?.label)) return;

  const { schema } = getDrizzleDb();
  const rostered = await loadMembersRosteredForWaitlist({
    executor: input.tx,
    waitlistId: input.tuesdayBackupWaitlistId,
    memberIds: [input.curlerMemberId],
  });
  if (rostered.size > 0) return;

  // Check whether the curler is already on this waitlist (primary or teammate).
  const activeOnTarget = await input.tx
    .select()
    .from(schema.waitlistEntries)
    .where(
      and(
        eq(schema.waitlistEntries.waitlist_id, input.tuesdayBackupWaitlistId),
        eq(schema.waitlistEntries.status, 'active'),
      ),
    );
  const existingTarget = activeOnTarget.find((row: (typeof activeOnTarget)[number]) =>
    waitlistEntryIncludesMember(input.curlerMemberId, row),
  );

  if (!existingTarget) {
    if (targetLeague.leagueType === 'bring_your_own_team') return;

    const joinedAt = new Date();
    const nextEntry = {
      member_id: input.curlerMemberId,
      waitlist_id: input.tuesdayBackupWaitlistId,
      source_registration_id: input.registrationId,
      team_roster_text: null,
      team_roster_placements: null,
      priority_rank: 1,
      desired_league_count: input.evaluation.desiredLeagueCount,
      status: 'active' as const,
      position_sort_key: backupPositionSortKey(input.registrationId, targetLeague.id),
      joined_at: timestampColumnValue(joinedAt),
      updated_at: sql`CURRENT_TIMESTAMP`,
    };
    const [inserted] = await input.tx
      .insert(schema.waitlistEntries)
      .values(nextEntry)
      .returning({ id: schema.waitlistEntries.id });
    const entryId: number = inserted.id;

    await assignWaitlistJoinOrder({
      waitlistId: input.tuesdayBackupWaitlistId,
      entryId,
      isLifetimeMember: await isLifetimeWaitlistMember(input.curlerMemberId),
      db: input.tx,
    });
    const queuePosition = await getWaitlistQueuePosition(input.tx, input.tuesdayBackupWaitlistId, entryId);
    await insertWaitlistAuditEvent(input.tx, {
      waitlistEntryId: entryId,
      leagueId: targetLeague.id,
      memberId: input.curlerMemberId,
      actorMemberId: input.actorMemberId,
      source: 'registration_submission',
      action: 'entry_created',
      reason: 'TUESDAY_BACKUP_WAITLIST_CREATED_FROM_REGISTRATION',
      before: null,
      after: { ...nextEntry, id: entryId },
      metadata: { sourceRegistrationId: input.registrationId, reason: 'TUESDAY_BACKUP_WAITLIST' },
      position: queuePosition?.position ?? null,
      queueTotal: queuePosition?.total ?? null,
    });
    input.notifications?.push({
      entryId,
      waitlistId: input.tuesdayBackupWaitlistId,
      leagueId: targetLeague.id,
      priorityRank: 1,
    });
  }

  // Load all active waitlist entries for this member (primary + teammate).
  const candidateRows = await input.tx
    .select({
      id: schema.waitlistEntries.id,
      memberId: schema.waitlistEntries.member_id,
      waitlistId: schema.waitlistEntries.waitlist_id,
      priorityRank: schema.waitlistEntries.priority_rank,
      joinedAt: schema.waitlistEntries.joined_at,
      teamRosterPlacements: schema.waitlistEntries.team_roster_placements,
    })
    .from(schema.waitlistEntries)
    .where(
      and(
        eq(schema.waitlistEntries.status, 'active'),
        or(
          eq(schema.waitlistEntries.member_id, input.curlerMemberId),
          isNotNull(schema.waitlistEntries.team_roster_placements),
        ),
      ),
    );

  const primaryEntries = candidateRows.filter((row: (typeof candidateRows)[number]) => row.memberId === input.curlerMemberId);
  const occupiedWaitlistIds = new Set(primaryEntries.map((row: (typeof candidateRows)[number]) => row.waitlistId));
  const teammateEntries = candidateRows.filter(
    (row: (typeof candidateRows)[number]) =>
      row.memberId !== input.curlerMemberId &&
      !occupiedWaitlistIds.has(row.waitlistId) &&
      waitlistEntryIncludesMember(input.curlerMemberId, row),
  );
  const allEntries = [...primaryEntries, ...teammateEntries];
  if (allEntries.length === 0) return;

  const byotWaitlistIds = await loadByotWaitlistIds(allEntries.map((entry) => entry.waitlistId));
  const updates = promoteBackupWaitlistOrder(allEntries, input.tuesdayBackupWaitlistId, byotWaitlistIds);
  const currentById = new Map(allEntries.map((entry) => [entry.id, entry]));

  for (const update of updates) {
    const before = currentById.get(update.id);
    if (!before || before.priorityRank === update.priorityRank) continue;
    await input.tx
      .update(schema.waitlistEntries)
      .set({ priority_rank: update.priorityRank, updated_at: sql`CURRENT_TIMESTAMP` })
      .where(eq(schema.waitlistEntries.id, update.id));
    await insertWaitlistAuditEvent(input.tx, {
      waitlistEntryId: update.id,
      memberId: before.memberId,
      actorMemberId: input.actorMemberId,
      source: 'registration_submission',
      action: 'entry_priority_changed',
      reason: 'TUESDAY_BACKUP_WAITLIST_SET_TOP_PRIORITY',
      before: { priority_rank: before.priorityRank },
      after: { priority_rank: update.priorityRank },
      metadata: { sourceRegistrationId: input.registrationId, reason: 'TUESDAY_BACKUP_WAITLIST' },
    });
  }
}
