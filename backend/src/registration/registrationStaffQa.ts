import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import { resolveAdjacentSessionsForLeagues } from '../services/curlingSessionService.js';
import type { Member } from '../types.js';
import { compareLeaguesByDayThenFirstDraw, sortLeaguesByDayOfWeekThenFirstDrawTime } from '../utils/leagueOrdering.js';
import { memberCanManageRegistrations } from '../utils/registrationStaffAccess.js';
import {
  DRAFT_REGISTRATION_STATUSES,
  SUBMITTED_CURLER_REGISTRATION_STATUSES,
} from './registrationDraftProgress.js';
import type { LeaguePriorityGuaranteeLabel } from './leaguePriorityRules.js';
import type { LeaguePriorityInput } from './registrationContext.js';
import {
  asPriorityLeague,
  evaluateGuaranteeLabels,
} from './registrationPriorityLabels.js';
import { RegistrationStaffValidationError } from './registrationStaffService.js';
import { memberContactEmails } from '../utils/memberParentEmail.js';
import { getScheduleRegistrationWindow } from './registrationShellService.js';
import { parseTeamRosterPlacements } from './waitlistTeamRoster.js';
import { isPermanentRosterSeat } from './permanentRosterSeat.js';

export const RETURNING_PLAYER_QA_STATUSES = [
  'not_yet_registered',
  'guaranteed_return',
  'guaranteed_fallback',
  'dropped',
  'third_or_higher',
  'sabbatical',
] as const;

export type ReturningPlayerQaStatus = (typeof RETURNING_PLAYER_QA_STATUSES)[number];

type DrizzleBundle = ReturnType<typeof getDrizzleDb>;

type RegistrationPickRow = {
  id: number;
  status: string;
  submittedAt: string | null;
  updatedAt: string;
  desiredLeagueCount: number | null;
  returningMemberAnswer: number | null;
};

type PickedRegistrationRow = RegistrationPickRow & { curlerMemberId: number };

export type ReturningMemberQaLeague = {
  id: number;
  name: string;
  dayOfWeek: number;
};

export type ReturningMemberQaRow = {
  memberId: number;
  memberName: string;
  memberEmail: string | null;
  parentEmail: string | null;
  previousLeagues: ReturningMemberQaLeague[];
  registrationId: number | null;
  registrationStatus: string | null;
};

export type SabbaticalQaLeague = ReturningMemberQaLeague;

export type SabbaticalQaRow = {
  memberId: number;
  memberName: string;
  memberEmail: string | null;
  leagues: SabbaticalQaLeague[];
  registrationId: number;
};

export type RequestedLeaguesQaLeague = ReturningMemberQaLeague;

export type RequestedLeaguesQaRequestedLeague = RequestedLeaguesQaLeague & {
  priorityRank: number;
};

export type RequestedLeaguesQaRow = {
  memberId: number;
  memberName: string;
  memberFirstName: string;
  memberEmail: string | null;
  parentEmail: string | null;
  registrationId: number;
  registrationStatus: string;
  requestedLeagueCount: number;
  rosteredLeagueCount: number;
  requestedLeagues: RequestedLeaguesQaRequestedLeague[];
  rosteredLeagues: RequestedLeaguesQaLeague[];
};

export type ReturningPlayerQaClassification = {
  status: ReturningPlayerQaStatus;
  priorityRank: number | null;
  guaranteeLabel: LeaguePriorityGuaranteeLabel | null;
};

function assertStaffAccess(actor: Member): void {
  if (!memberCanManageRegistrations(actor)) {
    throw new RegistrationStaffValidationError({ registration: 'You do not have permission to manage registrations.' });
  }
}

function memberName(row: {
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
} | null | undefined): string {
  if (!row) return 'Unknown curler';
  const parts = [row.first_name, row.last_name].map((part) => part?.trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : row.name?.trim() || row.email?.trim() || 'Unknown curler';
}

function isSubmittedStatus(status: string): boolean {
  return (SUBMITTED_CURLER_REGISTRATION_STATUSES as readonly string[]).includes(status);
}

function isDraftStatus(status: string): boolean {
  return (DRAFT_REGISTRATION_STATUSES as readonly string[]).includes(status);
}

function timestampToString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function timestampToStringOrNull(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  return timestampToString(value);
}

function newerRegistration(left: RegistrationPickRow, right: RegistrationPickRow): RegistrationPickRow {
  return left.updatedAt >= right.updatedAt ? left : right;
}

/** Prefer a submitted registration; otherwise the latest in-progress draft. Canceled rows are ignored. */
export function pickStaffRegistrationForQa<T extends RegistrationPickRow>(rows: readonly T[]): T | null {
  let submitted: T | null = null;
  let draft: T | null = null;
  for (const row of rows) {
    if (isSubmittedStatus(row.status)) {
      submitted = submitted ? (newerRegistration(submitted, row) as T) : row;
      continue;
    }
    if (isDraftStatus(row.status)) {
      draft = draft ? (newerRegistration(draft, row) as T) : row;
    }
  }
  return submitted ?? draft;
}

/** True when the member has no submitted registration for the QA session (drafts still count as not yet registered). */
export function isNotYetRegisteredForQa(registration: { status: string } | null | undefined): boolean {
  return registration == null || !isSubmittedStatus(registration.status);
}

function sortPreviousLeagues(leagues: ReturningMemberQaLeague[]): ReturningMemberQaLeague[] {
  const firstDrawByLeagueId = new Map<number, string>();
  return [...leagues].sort((a, b) =>
    compareLeaguesByDayThenFirstDraw(
      { id: a.id, name: a.name, dayOfWeek: a.dayOfWeek },
      { id: b.id, name: b.name, dayOfWeek: b.dayOfWeek },
      firstDrawByLeagueId,
    ),
  );
}

export function buildReturningMembersQaRows(input: {
  roster: Array<{
    memberId: number;
    memberName: string;
    memberEmail: string | null;
    parentEmail?: string | null;
    league: ReturningMemberQaLeague;
  }>;
  registrationsByMemberId: ReadonlyMap<number, RegistrationPickRow>;
}): ReturningMemberQaRow[] {
  const byMemberId = new Map<
    number,
    {
      memberName: string;
      memberEmail: string | null;
      parentEmail: string | null;
      leaguesById: Map<number, ReturningMemberQaLeague>;
    }
  >();
  for (const row of input.roster) {
    const existing = byMemberId.get(row.memberId);
    if (!existing) {
      byMemberId.set(row.memberId, {
        memberName: row.memberName,
        memberEmail: row.memberEmail,
        parentEmail: row.parentEmail ?? null,
        leaguesById: new Map([[row.league.id, row.league]]),
      });
      continue;
    }
    existing.leaguesById.set(row.league.id, row.league);
  }

  const members: ReturningMemberQaRow[] = [];
  for (const [memberId, row] of byMemberId) {
    const registration = input.registrationsByMemberId.get(memberId) ?? null;
    if (!isNotYetRegisteredForQa(registration)) continue;
    members.push({
      memberId,
      memberName: row.memberName,
      memberEmail: row.memberEmail,
      parentEmail: row.parentEmail,
      previousLeagues: sortPreviousLeagues([...row.leaguesById.values()]),
      registrationId: registration?.id ?? null,
      registrationStatus: registration?.status ?? null,
    });
  }
  return members.sort((a, b) => a.memberName.localeCompare(b.memberName) || a.memberId - b.memberId);
}

export function buildSabbaticalQaRows(input: {
  selections: Array<{
    memberId: number;
    memberName: string;
    memberEmail: string | null;
    registrationId: number;
    league: SabbaticalQaLeague;
  }>;
}): SabbaticalQaRow[] {
  const byMemberId = new Map<
    number,
    {
      memberName: string;
      memberEmail: string | null;
      registrationId: number;
      leaguesById: Map<number, SabbaticalQaLeague>;
    }
  >();
  for (const row of input.selections) {
    const existing = byMemberId.get(row.memberId);
    if (!existing) {
      byMemberId.set(row.memberId, {
        memberName: row.memberName,
        memberEmail: row.memberEmail,
        registrationId: row.registrationId,
        leaguesById: new Map([[row.league.id, row.league]]),
      });
      continue;
    }
    existing.leaguesById.set(row.league.id, row.league);
  }

  return [...byMemberId.entries()]
    .map(([memberId, row]) => ({
      memberId,
      memberName: row.memberName,
      memberEmail: row.memberEmail,
      leagues: sortPreviousLeagues([...row.leaguesById.values()]),
      registrationId: row.registrationId,
    }))
    .sort((a, b) => a.memberName.localeCompare(b.memberName) || a.memberId - b.memberId);
}

function firstNameSortKey(firstName: string, memberName: string): string {
  return firstName.trim() || memberName.trim();
}

export function buildRequestedLeaguesQaRows(input: {
  members: Array<{
    memberId: number;
    memberName: string;
    memberFirstName: string;
    memberEmail: string | null;
    parentEmail: string | null;
    registrationId: number;
    registrationStatus: string;
    requestedLeagueCount: number | null;
    requestedLeagues: RequestedLeaguesQaRequestedLeague[];
    rosteredLeagues: RequestedLeaguesQaLeague[];
  }>;
}): RequestedLeaguesQaRow[] {
  const rows: RequestedLeaguesQaRow[] = [];
  for (const member of input.members) {
    if (member.requestedLeagueCount == null || member.requestedLeagueCount <= 0) continue;
    const rosteredLeagues = sortPreviousLeagues(
      [...new Map(member.rosteredLeagues.map((league) => [league.id, league])).values()],
    );
    if (rosteredLeagues.length === member.requestedLeagueCount) continue;
    const requestedLeagues = [...member.requestedLeagues]
      .sort((a, b) => a.priorityRank - b.priorityRank || a.id - b.id)
      .filter((league, index, list) => list.findIndex((entry) => entry.id === league.id) === index);
    rows.push({
      memberId: member.memberId,
      memberName: member.memberName,
      memberFirstName: member.memberFirstName,
      memberEmail: member.memberEmail,
      parentEmail: member.parentEmail,
      registrationId: member.registrationId,
      registrationStatus: member.registrationStatus,
      requestedLeagueCount: member.requestedLeagueCount,
      rosteredLeagueCount: rosteredLeagues.length,
      requestedLeagues,
      rosteredLeagues,
    });
  }
  return rows.sort((a, b) => {
    const aOver = a.rosteredLeagueCount > a.requestedLeagueCount;
    const bOver = b.rosteredLeagueCount > b.requestedLeagueCount;
    if (aOver !== bOver) return aOver ? -1 : 1;
    if (aOver) {
      const surplusDiff =
        b.rosteredLeagueCount - b.requestedLeagueCount - (a.rosteredLeagueCount - a.requestedLeagueCount);
      if (surplusDiff !== 0) return surplusDiff;
    } else if (a.rosteredLeagueCount !== b.rosteredLeagueCount) {
      return a.rosteredLeagueCount - b.rosteredLeagueCount;
    }
    const firstNameDiff = firstNameSortKey(a.memberFirstName, a.memberName).localeCompare(
      firstNameSortKey(b.memberFirstName, b.memberName),
    );
    if (firstNameDiff !== 0) return firstNameDiff;
    const nameDiff = a.memberName.localeCompare(b.memberName);
    if (nameDiff !== 0) return nameDiff;
    return a.memberId - b.memberId;
  });
}

async function loadPickedRegistrationsByMemberId(
  db: DrizzleBundle['db'],
  schema: DrizzleBundle['schema'],
  sessionId: number,
  memberIds: number[],
): Promise<Map<number, PickedRegistrationRow>> {
  const registrationsByMemberId = new Map<number, PickedRegistrationRow>();
  if (memberIds.length === 0) return registrationsByMemberId;

  const registrationRows = await db
    .select({
      id: schema.curlingRegistrations.id,
      curlerMemberId: schema.curlingRegistrations.curler_member_id,
      status: schema.curlingRegistrations.status,
      submittedAt: schema.curlingRegistrations.submitted_at,
      updatedAt: schema.curlingRegistrations.updated_at,
      desiredLeagueCount: schema.curlingRegistrations.desired_league_count,
      returningMemberAnswer: schema.curlingRegistrations.returning_member_answer,
    })
    .from(schema.curlingRegistrations)
    .where(
      and(
        eq(schema.curlingRegistrations.session_id, sessionId),
        inArray(schema.curlingRegistrations.curler_member_id, memberIds),
      ),
    )
    .orderBy(desc(schema.curlingRegistrations.updated_at));

  const grouped = new Map<number, PickedRegistrationRow[]>();
  for (const row of registrationRows) {
    if (row.curlerMemberId == null) continue;
    const list = grouped.get(row.curlerMemberId) ?? [];
    list.push({
      id: row.id,
      curlerMemberId: row.curlerMemberId,
      status: row.status,
      submittedAt: timestampToStringOrNull(row.submittedAt),
      updatedAt: timestampToString(row.updatedAt),
      desiredLeagueCount: row.desiredLeagueCount,
      returningMemberAnswer: row.returningMemberAnswer,
    });
    grouped.set(row.curlerMemberId, list);
  }
  for (const [memberId, rows] of grouped) {
    const picked = pickStaffRegistrationForQa(rows);
    if (picked) registrationsByMemberId.set(memberId, picked);
  }
  return registrationsByMemberId;
}

export function emptyReturningPlayerQaCounts(): Record<ReturningPlayerQaStatus, number> {
  return {
    not_yet_registered: 0,
    guaranteed_return: 0,
    guaranteed_fallback: 0,
    dropped: 0,
    third_or_higher: 0,
    sabbatical: 0,
  };
}

/**
 * Maps a previous-session rostered player onto the QA status staff use to catch
 * missed or incorrect return registrations.
 *
 * Rank 1–2 on the list is the expected return path (green), even when the live
 * guarantee label is still assembling a roster or the window is open. Guaranteed
 * fallback wins over a generic 3rd+ label so a protected switch stays visible.
 */
export function classifyReturningPlayerQa(input: {
  hasSubmittedRegistration: boolean;
  leagueId: number;
  priorities: Array<{ leagueId: number; priorityRank: number }>;
  selections: Array<{ selectionType: string; leagueId: number | null }>;
  guaranteeLabelByLeagueId: ReadonlyMap<number, LeaguePriorityGuaranteeLabel>;
}): ReturningPlayerQaClassification {
  const priority = input.priorities.find((entry) => entry.leagueId === input.leagueId) ?? null;
  const guaranteeLabel = priority ? (input.guaranteeLabelByLeagueId.get(input.leagueId) ?? null) : null;
  const priorityRank = priority?.priorityRank ?? null;

  if (!input.hasSubmittedRegistration) {
    return { status: 'not_yet_registered', priorityRank, guaranteeLabel };
  }

  const selection = input.selections.find((entry) => entry.leagueId === input.leagueId);
  if (selection?.selectionType === 'sabbatical') {
    return { status: 'sabbatical', priorityRank, guaranteeLabel };
  }
  if (selection?.selectionType === 'drop' || !priority) {
    return { status: 'dropped', priorityRank: priority ? priorityRank : null, guaranteeLabel };
  }

  if (guaranteeLabel === 'guaranteed_fallback') {
    return { status: 'guaranteed_fallback', priorityRank, guaranteeLabel };
  }
  if (guaranteeLabel === 'guaranteed_return' || priority.priorityRank <= 2) {
    return { status: 'guaranteed_return', priorityRank, guaranteeLabel };
  }
  return { status: 'third_or_higher', priorityRank, guaranteeLabel };
}

export async function getStaffReturningPlayersQa(input: {
  actor: Member;
  sessionId: number;
  leagueId?: number;
}) {
  assertStaffAccess(input.actor);
  const { db, schema } = getDrizzleDb();

  const [session] = await db
    .select({
      id: schema.curlingSessions.id,
      name: schema.curlingSessions.name,
      seasonId: schema.curlingSessions.season_id,
    })
    .from(schema.curlingSessions)
    .where(eq(schema.curlingSessions.id, input.sessionId))
    .limit(1);
  if (!session) {
    throw new RegistrationStaffValidationError({ sessionId: 'Session was not found.' });
  }

  const leaguesUnsorted = await db
    .select({
      id: schema.leagues.id,
      name: schema.leagues.name,
      day_of_week: schema.leagues.day_of_week,
      session_id: schema.leagues.session_id,
      predecessor_league_id: schema.leagues.predecessor_league_id,
      league_type: schema.leagues.league_type,
      format: schema.leagues.format,
      waitlist_id: schema.leagues.waitlist_id,
      is_play_in_based: schema.leagues.is_play_in_based,
      exempt_from_return_quota: schema.leagues.exempt_from_return_quota,
      registration_fee_minor: schema.leagues.registration_fee_minor,
    })
    .from(schema.leagues)
    .where(eq(schema.leagues.session_id, input.sessionId));
  const leaguesSorted = await sortLeaguesByDayOfWeekThenFirstDrawTime(db, schema, leaguesUnsorted);

  const leagues = leaguesSorted.map((league) => ({
    id: league.id,
    name: league.name,
    dayOfWeek: league.day_of_week,
    predecessorLeagueId: league.predecessor_league_id,
  }));

  const window = await getScheduleRegistrationWindow(session.seasonId, session.id);
  const registrationState = window?.state ?? 'closed';
  const labelMode: 'priority' | 'open' = registrationState === 'open' ? 'open' : 'priority';

  const empty = {
    sessionId: session.id,
    sessionName: session.name,
    registrationState,
    leagues,
    league: null as {
      id: number;
      name: string;
      dayOfWeek: number;
    } | null,
    predecessor: null as {
      id: number;
      name: string;
      sessionName: string | null;
    } | null,
    players: [] as Array<{
      memberId: number;
      memberName: string;
      memberEmail: string | null;
      parentEmail: string | null;
      isTemporarySabbaticalFill: boolean;
      status: ReturningPlayerQaStatus;
      priorityRank: number | null;
      guaranteeLabel: LeaguePriorityGuaranteeLabel | null;
      registrationId: number | null;
      registrationStatus: string | null;
    }>,
    counts: emptyReturningPlayerQaCounts(),
  };

  if (input.leagueId == null) {
    return empty;
  }

  const selected = leaguesSorted.find((league) => league.id === input.leagueId);
  if (!selected) {
    throw new RegistrationStaffValidationError({ leagueId: 'League was not found in this session.' });
  }

  empty.league = { id: selected.id, name: selected.name, dayOfWeek: selected.day_of_week };

  if (selected.predecessor_league_id == null) {
    return empty;
  }

  const [predecessor] = await db
    .select({
      id: schema.leagues.id,
      name: schema.leagues.name,
      sessionName: schema.curlingSessions.name,
    })
    .from(schema.leagues)
    .leftJoin(schema.curlingSessions, eq(schema.leagues.session_id, schema.curlingSessions.id))
    .where(eq(schema.leagues.id, selected.predecessor_league_id))
    .limit(1);
  if (!predecessor) {
    return empty;
  }

  empty.predecessor = {
    id: predecessor.id,
    name: predecessor.name,
    sessionName: predecessor.sessionName,
  };

  const rosterRows = (
    await db
      .select({
        memberId: schema.leagueRoster.member_id,
        isTemporarySabbaticalFill: schema.leagueRoster.is_temporary_sabbatical_fill,
        memberName: schema.members.name,
        firstName: schema.members.first_name,
        lastName: schema.members.last_name,
        email: schema.members.email,
        guardian_email: schema.members.guardian_email,
        date_of_birth: schema.members.date_of_birth,
        lifetimeMember: schema.members.lifetime_member,
      })
      .from(schema.leagueRoster)
      .innerJoin(schema.members, eq(schema.leagueRoster.member_id, schema.members.id))
      .where(eq(schema.leagueRoster.league_id, predecessor.id))
  ).filter((row) => isPermanentRosterSeat(row.isTemporarySabbaticalFill));

  const memberIds = [...new Set(rosterRows.map((row) => row.memberId))];
  if (memberIds.length === 0) {
    return empty;
  }

  const registrationsByMemberId = await loadPickedRegistrationsByMemberId(db, schema, session.id, memberIds);

  const registrationIds = [...registrationsByMemberId.values()].map((row) => row.id);
  const prioritiesByRegistrationId = new Map<number, LeaguePriorityInput[]>();
  const selectionsByRegistrationId = new Map<number, Array<{ selectionType: string; leagueId: number | null }>>();

  if (registrationIds.length > 0) {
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

    const selectionRows = await db
      .select({
        registrationId: schema.registrationSelections.registration_id,
        selectionType: schema.registrationSelections.selection_type,
        leagueId: schema.registrationSelections.league_id,
      })
      .from(schema.registrationSelections)
      .where(inArray(schema.registrationSelections.registration_id, registrationIds));
    for (const row of selectionRows) {
      const list = selectionsByRegistrationId.get(row.registrationId) ?? [];
      list.push({ selectionType: row.selectionType, leagueId: row.leagueId });
      selectionsByRegistrationId.set(row.registrationId, list);
    }
  }

  const participatedByMemberId = new Map<number, Set<number>>();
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

  const predecessorIds = [
    ...new Set(leaguesSorted.map((league) => league.predecessor_league_id).filter((id): id is number => id != null)),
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
    for (const league of leaguesSorted) {
      if (league.predecessor_league_id == null) continue;
      returnEligibleMemberIdsByLeagueId.set(
        league.id,
        new Set(membersByPredecessorId.get(league.predecessor_league_id) ?? []),
      );
    }
  }

  const leaguesById = new Map(
    leaguesSorted.map((league) => [
      league.id,
      {
        id: league.id,
        predecessorLeagueId: league.predecessor_league_id,
        league: asPriorityLeague(league),
      },
    ]),
  );

  const counts = emptyReturningPlayerQaCounts();
  const players = rosterRows
    .map((row) => {
      const registration = registrationsByMemberId.get(row.memberId) ?? null;
      const priorities = registration ? (prioritiesByRegistrationId.get(registration.id) ?? []) : [];
      const selections = registration ? (selectionsByRegistrationId.get(registration.id) ?? []) : [];
      const guaranteeLabelByLeagueId =
        registration && priorities.length > 0
          ? evaluateGuaranteeLabels({
              priorities,
              desiredLeagueCount: registration.desiredLeagueCount,
              mode: labelMode,
              memberId: row.memberId,
              isReturningMember: registration.returningMemberAnswer === 1,
              isLifetimeMember: row.lifetimeMember === 1,
              participatedLeagueIds: participatedByMemberId.get(row.memberId) ?? new Set(),
              sabbaticals: sabbaticalsByMemberId.get(row.memberId) ?? [],
              leaguesById,
              returnEligibleMemberIdsByLeagueId,
            })
          : new Map<number, LeaguePriorityGuaranteeLabel>();
      const classified = classifyReturningPlayerQa({
        hasSubmittedRegistration: registration != null && isSubmittedStatus(registration.status),
        leagueId: selected.id,
        priorities,
        selections,
        guaranteeLabelByLeagueId,
      });
      counts[classified.status] += 1;
      return {
        memberId: row.memberId,
        memberName: memberName({
          name: row.memberName,
          first_name: row.firstName,
          last_name: row.lastName,
          email: row.email,
        }),
        memberEmail: row.email,
        parentEmail: memberContactEmails(row).parentEmail,
        isTemporarySabbaticalFill: row.isTemporarySabbaticalFill === 1,
        status: classified.status,
        priorityRank: classified.priorityRank,
        guaranteeLabel: classified.guaranteeLabel,
        registrationId: registration?.id ?? null,
        registrationStatus: registration?.status ?? null,
      };
    })
    .sort((a, b) => a.memberName.localeCompare(b.memberName) || a.memberId - b.memberId);

  return {
    ...empty,
    players,
    counts,
  };
}

export async function getStaffReturningMembersQa(input: { actor: Member; sessionId: number }) {
  assertStaffAccess(input.actor);
  const { db, schema } = getDrizzleDb();

  const [session] = await db
    .select({
      id: schema.curlingSessions.id,
      name: schema.curlingSessions.name,
      seasonName: schema.curlingSeasons.name,
    })
    .from(schema.curlingSessions)
    .innerJoin(schema.curlingSeasons, eq(schema.curlingSessions.season_id, schema.curlingSeasons.id))
    .where(eq(schema.curlingSessions.id, input.sessionId))
    .limit(1);
  if (!session) {
    throw new RegistrationStaffValidationError({ sessionId: 'Session was not found.' });
  }

  const adjacent = await resolveAdjacentSessionsForLeagues(session.id);
  const empty = {
    sessionId: session.id,
    sessionName: session.name,
    predecessorSession: null as {
      id: number;
      name: string;
      seasonName: string | null;
    } | null,
    previousRosterCount: 0,
    members: [] as ReturningMemberQaRow[],
  };

  if (adjacent.previous == null) {
    return empty;
  }

  const [predecessorSession] = await db
    .select({
      id: schema.curlingSessions.id,
      name: schema.curlingSessions.name,
      seasonName: schema.curlingSeasons.name,
    })
    .from(schema.curlingSessions)
    .innerJoin(schema.curlingSeasons, eq(schema.curlingSessions.season_id, schema.curlingSeasons.id))
    .where(eq(schema.curlingSessions.id, adjacent.previous.id))
    .limit(1);

  empty.predecessorSession = {
    id: adjacent.previous.id,
    name: predecessorSession?.name ?? adjacent.previous.name,
    seasonName: predecessorSession?.seasonName ?? null,
  };

  const previousLeaguesUnsorted = await db
    .select({
      id: schema.leagues.id,
      name: schema.leagues.name,
      day_of_week: schema.leagues.day_of_week,
    })
    .from(schema.leagues)
    .where(eq(schema.leagues.session_id, adjacent.previous.id));
  const previousLeagues = await sortLeaguesByDayOfWeekThenFirstDrawTime(db, schema, previousLeaguesUnsorted);
  if (previousLeagues.length === 0) {
    return empty;
  }

  const previousLeaguesById = new Map(
    previousLeagues.map((league) => [
      league.id,
      { id: league.id, name: league.name, dayOfWeek: league.day_of_week },
    ]),
  );

  const rosterRows = await db
    .select({
      memberId: schema.leagueRoster.member_id,
      leagueId: schema.leagueRoster.league_id,
      memberName: schema.members.name,
      firstName: schema.members.first_name,
      lastName: schema.members.last_name,
      email: schema.members.email,
      guardian_email: schema.members.guardian_email,
      date_of_birth: schema.members.date_of_birth,
    })
    .from(schema.leagueRoster)
    .innerJoin(schema.members, eq(schema.leagueRoster.member_id, schema.members.id))
    .where(
      inArray(
        schema.leagueRoster.league_id,
        previousLeagues.map((league) => league.id),
      ),
    );

  const memberIds = [...new Set(rosterRows.map((row) => row.memberId))];
  const registrationsByMemberId = await loadPickedRegistrationsByMemberId(db, schema, session.id, memberIds);
  const members = buildReturningMembersQaRows({
    roster: rosterRows.flatMap((row) => {
      const league = previousLeaguesById.get(row.leagueId);
      if (!league) return [];
      return [
        {
          memberId: row.memberId,
          memberName: memberName({
            name: row.memberName,
            first_name: row.firstName,
            last_name: row.lastName,
            email: row.email,
          }),
          memberEmail: row.email,
          parentEmail: memberContactEmails(row).parentEmail,
          league,
        },
      ];
    }),
    registrationsByMemberId,
  });

  return {
    ...empty,
    previousRosterCount: memberIds.length,
    members,
  };
}

export async function getStaffSabbaticalsQa(input: { actor: Member; sessionId: number }) {
  assertStaffAccess(input.actor);
  const { db, schema } = getDrizzleDb();

  const [session] = await db
    .select({
      id: schema.curlingSessions.id,
      name: schema.curlingSessions.name,
    })
    .from(schema.curlingSessions)
    .where(eq(schema.curlingSessions.id, input.sessionId))
    .limit(1);
  if (!session) {
    throw new RegistrationStaffValidationError({ sessionId: 'Session was not found.' });
  }

  const empty = {
    sessionId: session.id,
    sessionName: session.name,
    members: [] as SabbaticalQaRow[],
  };

  const registrationRows = await db
    .select({
      id: schema.curlingRegistrations.id,
      curlerMemberId: schema.curlingRegistrations.curler_member_id,
      status: schema.curlingRegistrations.status,
      submittedAt: schema.curlingRegistrations.submitted_at,
      updatedAt: schema.curlingRegistrations.updated_at,
      desiredLeagueCount: schema.curlingRegistrations.desired_league_count,
      returningMemberAnswer: schema.curlingRegistrations.returning_member_answer,
    })
    .from(schema.curlingRegistrations)
    .where(
      and(
        eq(schema.curlingRegistrations.session_id, session.id),
        inArray(schema.curlingRegistrations.status, [...SUBMITTED_CURLER_REGISTRATION_STATUSES]),
      ),
    )
    .orderBy(desc(schema.curlingRegistrations.updated_at));

  const grouped = new Map<number, PickedRegistrationRow[]>();
  for (const row of registrationRows) {
    if (row.curlerMemberId == null) continue;
    const list = grouped.get(row.curlerMemberId) ?? [];
    list.push({
      id: row.id,
      curlerMemberId: row.curlerMemberId,
      status: row.status,
      submittedAt: timestampToStringOrNull(row.submittedAt),
      updatedAt: timestampToString(row.updatedAt),
      desiredLeagueCount: row.desiredLeagueCount,
      returningMemberAnswer: row.returningMemberAnswer,
    });
    grouped.set(row.curlerMemberId, list);
  }

  const registrationsByMemberId = new Map<number, PickedRegistrationRow>();
  for (const [memberId, rows] of grouped) {
    const picked = pickStaffRegistrationForQa(rows);
    if (picked) registrationsByMemberId.set(memberId, picked);
  }

  const registrationIds = [...registrationsByMemberId.values()].map((row) => row.id);
  if (registrationIds.length === 0) {
    return empty;
  }

  const selectionRows = await db
    .select({
      registrationId: schema.registrationSelections.registration_id,
      leagueId: schema.registrationSelections.league_id,
    })
    .from(schema.registrationSelections)
    .where(
      and(
        inArray(schema.registrationSelections.registration_id, registrationIds),
        eq(schema.registrationSelections.selection_type, 'sabbatical'),
      ),
    );

  const leagueIds = [
    ...new Set(selectionRows.map((row) => row.leagueId).filter((id): id is number => id != null)),
  ];
  if (leagueIds.length === 0) {
    return empty;
  }

  const leagueRows = await db
    .select({
      id: schema.leagues.id,
      name: schema.leagues.name,
      day_of_week: schema.leagues.day_of_week,
    })
    .from(schema.leagues)
    .where(inArray(schema.leagues.id, leagueIds));
  const leaguesById = new Map(
    leagueRows.map((league) => [league.id, { id: league.id, name: league.name, dayOfWeek: league.day_of_week }]),
  );

  const memberIds = [...registrationsByMemberId.keys()];
  const memberRows = await db
    .select({
      id: schema.members.id,
      name: schema.members.name,
      firstName: schema.members.first_name,
      lastName: schema.members.last_name,
      email: schema.members.email,
    })
    .from(schema.members)
    .where(inArray(schema.members.id, memberIds));
  const membersById = new Map(memberRows.map((row) => [row.id, row]));

  const registrationIdToMemberId = new Map(
    [...registrationsByMemberId.entries()].map(([memberId, registration]) => [registration.id, memberId]),
  );

  const members = buildSabbaticalQaRows({
    selections: selectionRows.flatMap((row) => {
      if (row.leagueId == null) return [];
      const league = leaguesById.get(row.leagueId);
      if (!league) return [];
      const memberId = registrationIdToMemberId.get(row.registrationId);
      if (memberId == null) return [];
      const registration = registrationsByMemberId.get(memberId);
      if (!registration) return [];
      const member = membersById.get(memberId);
      return [
        {
          memberId,
          memberName: memberName({
            name: member?.name,
            first_name: member?.firstName,
            last_name: member?.lastName,
            email: member?.email,
          }),
          memberEmail: member?.email ?? null,
          registrationId: registration.id,
          league,
        },
      ];
    }),
  });

  return {
    ...empty,
    members,
  };
}

export async function getStaffRequestedLeaguesQa(input: { actor: Member; sessionId: number }) {
  assertStaffAccess(input.actor);
  const { db, schema } = getDrizzleDb();

  const [session] = await db
    .select({
      id: schema.curlingSessions.id,
      name: schema.curlingSessions.name,
    })
    .from(schema.curlingSessions)
    .where(eq(schema.curlingSessions.id, input.sessionId))
    .limit(1);
  if (!session) {
    throw new RegistrationStaffValidationError({ sessionId: 'Session was not found.' });
  }

  const empty = {
    sessionId: session.id,
    sessionName: session.name,
    members: [] as RequestedLeaguesQaRow[],
  };

  const registrationRows = await db
    .select({
      id: schema.curlingRegistrations.id,
      curlerMemberId: schema.curlingRegistrations.curler_member_id,
      status: schema.curlingRegistrations.status,
      submittedAt: schema.curlingRegistrations.submitted_at,
      updatedAt: schema.curlingRegistrations.updated_at,
      desiredLeagueCount: schema.curlingRegistrations.desired_league_count,
      returningMemberAnswer: schema.curlingRegistrations.returning_member_answer,
    })
    .from(schema.curlingRegistrations)
    .where(
      and(
        eq(schema.curlingRegistrations.session_id, session.id),
        inArray(schema.curlingRegistrations.status, [...SUBMITTED_CURLER_REGISTRATION_STATUSES]),
      ),
    )
    .orderBy(desc(schema.curlingRegistrations.updated_at));

  const grouped = new Map<number, PickedRegistrationRow[]>();
  for (const row of registrationRows) {
    if (row.curlerMemberId == null) continue;
    const list = grouped.get(row.curlerMemberId) ?? [];
    list.push({
      id: row.id,
      curlerMemberId: row.curlerMemberId,
      status: row.status,
      submittedAt: timestampToStringOrNull(row.submittedAt),
      updatedAt: timestampToString(row.updatedAt),
      desiredLeagueCount: row.desiredLeagueCount,
      returningMemberAnswer: row.returningMemberAnswer,
    });
    grouped.set(row.curlerMemberId, list);
  }

  const registrationsByMemberId = new Map<number, PickedRegistrationRow>();
  for (const [memberId, rows] of grouped) {
    const picked = pickStaffRegistrationForQa(rows);
    if (picked) registrationsByMemberId.set(memberId, picked);
  }

  const memberIds = [...registrationsByMemberId.keys()];
  if (memberIds.length === 0) {
    return empty;
  }

  const sessionLeaguesUnsorted = await db
    .select({
      id: schema.leagues.id,
      name: schema.leagues.name,
      day_of_week: schema.leagues.day_of_week,
    })
    .from(schema.leagues)
    .where(eq(schema.leagues.session_id, session.id));
  const sessionLeagues = await sortLeaguesByDayOfWeekThenFirstDrawTime(db, schema, sessionLeaguesUnsorted);
  const leaguesById = new Map(
    sessionLeagues.map((league) => [league.id, { id: league.id, name: league.name, dayOfWeek: league.day_of_week }]),
  );

  const registrationIds = [...registrationsByMemberId.values()].map((row) => row.id);
  const requestedByRegistrationId = new Map<number, RequestedLeaguesQaRequestedLeague[]>();
  if (registrationIds.length > 0) {
    const priorityRows = await db
      .select({
        registrationId: schema.registrationLeaguePriorities.registration_id,
        leagueId: schema.registrationLeaguePriorities.league_id,
        priorityRank: schema.registrationLeaguePriorities.priority_rank,
      })
      .from(schema.registrationLeaguePriorities)
      .where(inArray(schema.registrationLeaguePriorities.registration_id, registrationIds));
    for (const row of priorityRows) {
      const league = leaguesById.get(row.leagueId);
      if (!league) continue;
      const list = requestedByRegistrationId.get(row.registrationId) ?? [];
      list.push({ ...league, priorityRank: row.priorityRank });
      requestedByRegistrationId.set(row.registrationId, list);
    }
  }

  const rosteredByMemberId = new Map<number, RequestedLeaguesQaLeague[]>();
  if (sessionLeagues.length > 0) {
    const rosterRows = await db
      .select({
        memberId: schema.leagueRoster.member_id,
        leagueId: schema.leagueRoster.league_id,
      })
      .from(schema.leagueRoster)
      .where(
        and(
          inArray(
            schema.leagueRoster.league_id,
            sessionLeagues.map((league) => league.id),
          ),
          inArray(schema.leagueRoster.member_id, memberIds),
        ),
      );
    for (const row of rosterRows) {
      const league = leaguesById.get(row.leagueId);
      if (!league) continue;
      const list = rosteredByMemberId.get(row.memberId) ?? [];
      list.push(league);
      rosteredByMemberId.set(row.memberId, list);
    }
  }

  const memberRows = await db
    .select({
      id: schema.members.id,
      name: schema.members.name,
      firstName: schema.members.first_name,
      lastName: schema.members.last_name,
      email: schema.members.email,
      guardian_email: schema.members.guardian_email,
      date_of_birth: schema.members.date_of_birth,
    })
    .from(schema.members)
    .where(inArray(schema.members.id, memberIds));
  const membersById = new Map(memberRows.map((row) => [row.id, row]));

  const members = buildRequestedLeaguesQaRows({
    members: [...registrationsByMemberId.entries()].flatMap(([memberId, registration]) => {
      const member = membersById.get(memberId);
      if (!member) return [];
      const contacts = memberContactEmails(member);
      return [
        {
          memberId,
          memberName: memberName({
            name: member.name,
            first_name: member.firstName,
            last_name: member.lastName,
            email: member.email,
          }),
          memberFirstName: member.firstName?.trim() ?? '',
          memberEmail: contacts.email,
          parentEmail: contacts.parentEmail,
          registrationId: registration.id,
          registrationStatus: registration.status,
          requestedLeagueCount: registration.desiredLeagueCount,
          requestedLeagues: requestedByRegistrationId.get(registration.id) ?? [],
          rosteredLeagues: rosteredByMemberId.get(memberId) ?? [],
        },
      ];
    }),
  });

  return {
    ...empty,
    members,
  };
}
