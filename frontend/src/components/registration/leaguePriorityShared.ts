/**
 * Client half of the league priority model. The guarantee-label algorithm and
 * the play-in ordering clamp are imported from the same module the server uses,
 * so the chips the registrant sees while reordering cannot drift from the
 * labels the server assigns on save.
 */
import {
  clampPriorityOrder,
  countPriorityRoster,
  expectedByotRosterSize,
  isGuaranteedLabel,
  labelPriorityEntries,
  leagueHasTemporaryFillVacancy,
  leagueHasVacancies,
  immediateChargeEntries,
  LEAGUE_PRIORITY_GUARANTEE_LABEL_TEXT,
  leaguePriorityGuaranteeLabelText,
  MAX_DESIRED_LEAGUE_COUNT,
  MAX_PROTECTED_CLAIMS,
  MAX_SIMULTANEOUS_SABBATICALS,
  MIN_PLAY_IN_ROSTER_SIZE,
  overlayExistingByotTeamRoster,
  memberIdsFromExistingByotTeam,
  pendingRosterNames,
  priorityHasDeclaredRoster,
  priorityHasLinkedMemberRoster,
  priorityRosterAllReturning,
  priorityRosterIsComplete,
  priorityRosterMeetsPlayInMinimum,
  omitLeaveBehindDecisionsForListedLeagues,
  type LabeledPriorityEntry,
  type LeaguePriorityGuaranteeLabel,
  type PriorityLabelCandidate,
  type PriorityLabelMode,
  type PriorityLabelResult,
} from '../../../../backend/src/registration/leaguePriorityRules';
import type {
  ContinuingSabbaticalSummary,
  LeagueCatalogItem,
  RegistrationByotDeclaredTeamSummary,
  RegistrationLeagueEvaluation,
  RegistrationPlayInEntrySummary,
  TeamSabbaticalAlreadyRegisteredSummary,
} from './registrationViewEditShared';

export {
  clampPriorityOrder,
  countPriorityRoster,
  expectedByotRosterSize,
  isGuaranteedLabel,
  labelPriorityEntries,
  leagueHasTemporaryFillVacancy,
  leagueHasVacancies,
  immediateChargeEntries,
  LEAGUE_PRIORITY_GUARANTEE_LABEL_TEXT,
  leaguePriorityGuaranteeLabelText,
  MAX_DESIRED_LEAGUE_COUNT,
  MAX_PROTECTED_CLAIMS,
  MAX_SIMULTANEOUS_SABBATICALS,
  MIN_PLAY_IN_ROSTER_SIZE,
  pendingRosterNames,
  priorityHasDeclaredRoster,
  priorityRosterAllReturning,
  priorityRosterIsComplete,
  priorityRosterMeetsPlayInMinimum,
  overlayExistingByotTeamRoster,
  omitLeaveBehindDecisionsForListedLeagues,
};
export type { LabeledPriorityEntry, LeaguePriorityGuaranteeLabel, PriorityLabelMode, PriorityLabelResult };

/** Open-registration picker status. Seats are not confirmed until staff place them. */
export function leagueCatalogAvailabilityLabel(_league?: {
  allowsWaitlist?: boolean;
  activeWaitlistEntryCount?: number | null;
  openSpotCount?: number | null;
}): 'Subject to availability' {
  return 'Subject to availability';
}

/** One league on the registrant's list, most wanted first. */
export type LeaguePriorityInput = {
  leagueId: number;
  priorityRank: number;
  /** Newline-separated names of teammates who do not have member accounts. */
  byotTeammateText?: string | null;
  teamRosterPlacements?: Array<{ memberId: number }> | null;
};

/** What to do with a league the registrant played last session but left off their list. */
export type PriorLeagueDecision = {
  leagueId: number;
  decision: 'sabbatical' | 'drop';
  isTemporarySabbaticalFill?: boolean;
};

export type RegistrationLeagueCatalogPayload = {
  leagues: LeagueCatalogItem[];
  registrationState?: PriorityLabelMode | 'closed';
  hasLifetimeMembership?: boolean;
  priorities: LeaguePriorityInput[];
  desiredLeagueCount: number | null;
  maxDesiredLeagueCount: number;
  priorSeasonLeagueIds: number[];
  priorLeagueDecisions: PriorLeagueDecision[];
  activeLeagueIds: number[];
  participatedLeagueIds: number[];
  returnRightLeagueIds: number[];
  /**
   * Members who hold a return right for each bring-your-own-team league. Used
   * live to decide whether a declared roster earns a guaranteed return.
   */
  returnEligibleMemberIdsByLeagueId?: Record<number, number[]>;
  priorDoublesPartnerByLeagueId?: Record<number, { memberId: number; name: string | null }>;
  continuingSabbaticals?: ContinuingSabbaticalSummary[];
  teamSabbaticalsAlreadyRegistered?: TeamSabbaticalAlreadyRegisteredSummary[];
  /** Session sabbatical fee used in the leave-league sabbatical option copy. */
  sabbaticalFeeMinor?: number;
  existingWaitlistEntries?: Array<{
    waitlistId: number;
    leagueId: number;
    status: string;
    position?: number | null;
    queueTotal?: number | null;
  }>;
  basicIceFallbackInterest: boolean | null;
  tuesdayBackupWaitlistId?: number | null;
  currentTopWaitlistId?: number | null;
  collectBasicIceFallback: boolean;
  playInEntry?: Record<number, RegistrationPlayInEntrySummary>;
  byotEntry?: Record<number, RegistrationByotDeclaredTeamSummary>;
  evaluation?: RegistrationLeagueEvaluation;
};

export type LeaguePrioritySavePayload = {
  desiredLeagueCount: number | null;
  priorities: LeaguePriorityInput[];
  priorLeagueDecisions: PriorLeagueDecision[];
  basicIceFallbackInterest?: boolean | null;
  tuesdayBackupWaitlistId?: number | null;
};

export type TuesdayBackupWaitlistOption = {
  waitlistId: number;
  leagueId: number;
  leagueName: string;
  isExisting: boolean;
  isCurrentTop: boolean;
  isByot: boolean;
  position: number | null;
  queueTotal: number | null;
};

/**
 * Eligible waitlists for the Tuesday Evening "Backup League Waitlist" picker.
 * Excludes play-in leagues, Junior Recreational, leagues without a waitlist,
 * leagues already confirmed on the priority list, and unjoined BYOT leagues
 * (which require a team roster to join).
 */
export function tuesdayBackupWaitlistOptions(input: {
  eligibleLeagues: LeagueCatalogItem[];
  evaluation: PriorityLabelResult;
  existingWaitlistEntries: RegistrationLeagueCatalogPayload['existingWaitlistEntries'];
  currentTopWaitlistId?: number | null;
}): TuesdayBackupWaitlistOption[] {
  const confirmedLeagueIds = new Set(
    input.evaluation.entries
      .filter(
        (entry) =>
          entry.label === 'guaranteed_return' ||
          entry.label === 'guaranteed_fallback' ||
          entry.label === 'available',
      )
      .map((entry) => entry.leagueId),
  );
  const activeExistingByWaitlistId = new Map<
    number,
    NonNullable<RegistrationLeagueCatalogPayload['existingWaitlistEntries']>[number]
  >();
  for (const entry of input.existingWaitlistEntries ?? []) {
    if (entry.status !== 'active') continue;
    if (!activeExistingByWaitlistId.has(entry.waitlistId)) {
      activeExistingByWaitlistId.set(entry.waitlistId, entry);
    }
  }

  const seenWaitlistIds = new Set<number>();
  const existingOptions: TuesdayBackupWaitlistOption[] = [];
  const newOptions: TuesdayBackupWaitlistOption[] = [];

  for (const league of input.eligibleLeagues) {
    if (league.isPlayInBased === true || league.isJuniorRecreational === true) continue;
    if (!league.allowsWaitlist || league.waitlistId == null) continue;
    if (confirmedLeagueIds.has(league.id)) continue;
    if (seenWaitlistIds.has(league.waitlistId)) continue;

    const existing = activeExistingByWaitlistId.get(league.waitlistId);
    const isByot = league.leagueType === 'bring_your_own_team';
    if (isByot && !existing) continue;

    seenWaitlistIds.add(league.waitlistId);
    const option: TuesdayBackupWaitlistOption = {
      waitlistId: league.waitlistId,
      leagueId: league.id,
      leagueName: league.name,
      isExisting: Boolean(existing),
      isCurrentTop: input.currentTopWaitlistId != null && league.waitlistId === input.currentTopWaitlistId,
      isByot,
      position: existing?.position ?? null,
      queueTotal: existing?.queueTotal ?? null,
    };
    if (option.isExisting) {
      existingOptions.push(option);
    } else {
      newOptions.push(option);
    }
  }

  existingOptions.sort((a, b) => Number(b.isCurrentTop) - Number(a.isCurrentTop));
  return [...existingOptions, ...newOptions];
}

export function initialTuesdayBackupWaitlistId(input: {
  savedWaitlistId?: number | null;
  currentTopWaitlistId?: number | null;
  options: TuesdayBackupWaitlistOption[];
}): number | null {
  const validIds = new Set(input.options.map((option) => option.waitlistId));
  if (input.savedWaitlistId != null && validIds.has(input.savedWaitlistId)) {
    return input.savedWaitlistId;
  }
  if (input.currentTopWaitlistId != null && validIds.has(input.currentTopWaitlistId)) {
    return input.currentTopWaitlistId;
  }
  const firstExisting = input.options.find((option) => option.isExisting);
  return firstExisting?.waitlistId ?? null;
}

export function leagueById(leagues: LeagueCatalogItem[]): Record<number, LeagueCatalogItem | undefined> {
  return Object.fromEntries(leagues.map((league) => [league.id, league]));
}

/** Basic ice privileges only include leagues listed as free (no registration fee). */
export function isFreeLeague(league: Pick<LeagueCatalogItem, 'registrationFeeMinor'> | undefined): boolean {
  return (league?.registrationFeeMinor ?? 0) === 0;
}

/** Standard and doubles leagues that allow a sabbatical. Four-person BYOT leagues never do. */
export function isSabbaticalEligibleLeague(
  league: Pick<LeagueCatalogItem, 'allowsSabbatical' | 'leagueType' | 'format' | 'isJuniorRecreational'> | undefined,
): boolean {
  return (
    league?.allowsSabbatical === true &&
    (league.leagueType !== 'bring_your_own_team' || league.format === 'doubles') &&
    league.isJuniorRecreational !== true
  );
}

export function isDoublesTeamSabbaticalLeague(
  league: Pick<LeagueCatalogItem, 'allowsSabbatical' | 'leagueType' | 'format'> | undefined,
): boolean {
  return (
    league?.allowsSabbatical === true &&
    league.leagueType === 'bring_your_own_team' &&
    league.format === 'doubles'
  );
}

export type PriorityListOptions = {
  /** When true, paid leagues cannot be seeded, merged, or kept on the list. */
  freeLeaguesOnly?: boolean;
  /** Registering curler's member id, omitted when pre-filling team rosters. */
  registrantMemberId?: number | null;
};

function isSelectablePriorityLeague(league: LeagueCatalogItem): boolean {
  return league.isJuniorRecreational !== true;
}

function allowedLeagueIds(leagues: LeagueCatalogItem[], freeLeaguesOnly: boolean | undefined): Set<number> | null {
  const selectable = leagues.filter(isSelectablePriorityLeague);
  if (!freeLeaguesOnly) {
    return selectable.length === leagues.length ? null : new Set(selectable.map((league) => league.id));
  }
  return new Set(selectable.filter(isFreeLeague).map((league) => league.id));
}

export function filterPrioritiesToAllowedLeagues(
  priorities: LeaguePriorityInput[],
  leagues: LeagueCatalogItem[],
  freeLeaguesOnly: boolean | undefined,
): LeaguePriorityInput[] {
  const allowed = allowedLeagueIds(leagues, freeLeaguesOnly);
  if (!allowed) return priorities;
  const next = priorities.filter((priority) => allowed.has(priority.leagueId));
  if (next.length === priorities.length) return priorities;
  return normalizePriorityOrder(next, leagues);
}

/**
 * Mirrors `hasReturnRight` on the server. A standard league's return right is
 * decided by prior participation or a sabbatical; play-in leagues are never
 * guaranteed at registration time.
 */
export function hasReturnRight(input: {
  league: LeagueCatalogItem | undefined;
  priority: LeaguePriorityInput;
  returnRightLeagueIds: ReadonlySet<number>;
  playInEntry?: Record<number, RegistrationPlayInEntrySummary>;
  priorLeagueDecisions?: PriorLeagueDecision[];
  teamSabbaticalLeagueIds?: ReadonlySet<number>;
  registrantMemberId: number | null;
  registrationState?: PriorityLabelMode | 'closed';
}): boolean {
  const { league } = input;
  if (!league) return false;
  if (league.isPlayInBased === true) return false;
  if (input.registrationState != null && input.registrationState !== 'priority') return false;
  if (isDoublesTeamSabbaticalLeague(league)) {
    const hasCurrentSessionTeamSabbatical =
      input.teamSabbaticalLeagueIds?.has(league.id) === true ||
      (input.priorLeagueDecisions ?? []).some(
        (decision) => decision.leagueId === league.id && decision.decision === 'sabbatical',
      );
    if (hasCurrentSessionTeamSabbatical) return false;
  }
  return input.returnRightLeagueIds.has(league.id);
}

export function evaluatePriorityList(input: {
  priorities: LeaguePriorityInput[];
  leagues: LeagueCatalogItem[];
  desiredLeagueCount: number | null;
  returnRightLeagueIds: number[];
  returnEligibleMemberIdsByLeagueId?: Record<number, number[]>;
  playInEntry?: Record<number, RegistrationPlayInEntrySummary>;
  byotEntry?: Record<number, RegistrationByotDeclaredTeamSummary>;
  priorLeagueDecisions: PriorLeagueDecision[];
  teamSabbaticalsAlreadyRegistered?: TeamSabbaticalAlreadyRegisteredSummary[];
  registrantMemberId: number | null;
  registrationState?: PriorityLabelMode | 'closed';
  hasLifetimeMembership?: boolean;
}): PriorityLabelResult {
  const leagues = leagueById(input.leagues);
  const returnRightLeagueIds = new Set(input.returnRightLeagueIds);
  const teamSabbaticalLeagueIds = new Set(
    (input.teamSabbaticalsAlreadyRegistered ?? []).map((entry) => entry.leagueId),
  );
  const candidates: PriorityLabelCandidate[] = input.priorities.map((priority) => {
    const league = leagues[priority.leagueId];
    const labeledRoster = overlayExistingByotTeamRoster(
      priority,
      memberIdsFromExistingByotTeam(input.byotEntry?.[priority.leagueId]),
      input.registrantMemberId,
    );
    const hasRight = hasReturnRight({
      league,
      priority,
      returnRightLeagueIds,
      playInEntry: input.playInEntry,
      priorLeagueDecisions: input.priorLeagueDecisions,
      teamSabbaticalLeagueIds,
      registrantMemberId: input.registrantMemberId,
      registrationState: input.registrationState,
    });
    const returnEligibleMemberIds = new Set(input.returnEligibleMemberIdsByLeagueId?.[priority.leagueId] ?? []);
    if (hasRight && input.registrantMemberId != null) {
      returnEligibleMemberIds.add(input.registrantMemberId);
    }
    const onExistingPlayInTeam =
      league?.isPlayInBased === true && input.playInEntry?.[priority.leagueId]?.onExistingTeam === true;
    return {
      leagueId: priority.leagueId,
      priorityRank: priority.priorityRank,
      hasReturnRight: hasRight,
      rosterComplete: league ? priorityRosterIsComplete(league, labeledRoster, input.registrantMemberId) : false,
      rosterMeetsPlayInMinimum: league
        ? onExistingPlayInTeam || priorityRosterMeetsPlayInMinimum(league, labeledRoster, input.registrantMemberId)
        : false,
      rosterAllReturning: league
        ? priorityRosterAllReturning(league, labeledRoster, returnEligibleMemberIds, input.registrantMemberId)
        : false,
      feeMinor: league?.registrationFeeMinor ?? 0,
      allowsWaitlist: league?.allowsWaitlist === true,
      isPlayInBased: league?.isPlayInBased === true,
      exemptFromReturnQuota: league?.exemptFromReturnQuota === true,
      hasVacancies: leagueHasVacancies(league),
      hasTemporaryFillVacancy: leagueHasTemporaryFillVacancy(league),
      playInGuaranteed: false,
      isInstructional: league?.format === 'instructional',
    };
  });

  return labelPriorityEntries({
    candidates,
    desiredLeagueCount: input.desiredLeagueCount,
    mode: input.registrationState === 'open' ? 'open' : 'priority',
    isLifetimeMember: input.hasLifetimeMembership === true,
  });
}

/** Renumbers ranks from 1 and re-applies the play-in clamp. */
export function normalizePriorityOrder(
  priorities: LeaguePriorityInput[],
  leagues: LeagueCatalogItem[],
): LeaguePriorityInput[] {
  return clampPriorityOrder(priorities, leagueById(leagues));
}

/**
 * Seeds an empty list: the leagues the registrant played last session, plus any
 * league they are already waitlisted for or already declared onto as a teammate.
 * Waitlisted and existing declared-team leagues lead because the registrant
 * already has a stake in them.
 */
export function seedPriorityList(
  payload: RegistrationLeagueCatalogPayload,
  options?: PriorityListOptions,
): LeaguePriorityInput[] {
  const allowed = allowedLeagueIds(payload.leagues, options?.freeLeaguesOnly);
  const priorSeasonLeagueIds = allowed
    ? payload.priorSeasonLeagueIds.filter((leagueId) => allowed.has(leagueId))
    : payload.priorSeasonLeagueIds;
  return applyPriorSessionPlayInTeamRosters(
    mergeExistingPlayInTeamLeagues(
      mergeActiveWaitlistLeagues(
        normalizePriorityOrder(
          priorSeasonLeagueIds.map((leagueId, index) => ({ leagueId, priorityRank: index + 1 })),
          payload.leagues,
        ),
        payload,
        options,
      ),
      payload,
      options,
    ),
    payload,
    options?.registrantMemberId,
  );
}

/**
 * Initial list for the priority page. A saved list is the registrant's last
 * confirmed order and is not re-seeded with waitlist leagues they already
 * removed. Leagues they were already added to as a teammate still join the list,
 * because another teammate declared them. An empty list still seeds
 * last-session leagues plus active waitlist entries (first visit, or joining a
 * waitlist before any save).
 */
export function hydratePriorityList(
  payload: RegistrationLeagueCatalogPayload,
  options?: PriorityListOptions,
): LeaguePriorityInput[] {
  const allowed = allowedLeagueIds(payload.leagues, options?.freeLeaguesOnly);
  if (payload.priorities.length > 0) {
    const source = allowed
      ? payload.priorities.filter((priority) => allowed.has(priority.leagueId))
      : payload.priorities;
    return applyPriorSessionPlayInTeamRosters(
      mergeExistingPlayInTeamLeagues(
        normalizePriorityOrder(source, payload.leagues),
        payload,
        options,
      ),
      payload,
      options?.registrantMemberId,
    );
  }
  const source = payload.priorSeasonLeagueIds.map((leagueId, index) => ({
    leagueId,
    priorityRank: index + 1,
  }));
  const base = normalizePriorityOrder(
    allowed ? source.filter((priority) => allowed.has(priority.leagueId)) : source,
    payload.leagues,
  );
  return applyPriorSessionPlayInTeamRosters(
    mergeExistingPlayInTeamLeagues(
      mergeActiveWaitlistLeagues(base, payload, options),
      payload,
      options,
    ),
    payload,
    options?.registrantMemberId,
  );
}

function isSeedableWaitlistEntry(entry: { status: string }): boolean {
  return entry.status === 'active' || entry.status === 'offered';
}

/** Active or offered waitlist league ids in the catalog, de-duplicated. */
export function seedableWaitlistLeagueIds(payload: RegistrationLeagueCatalogPayload): number[] {
  return [
    ...new Set(
      (payload.existingWaitlistEntries ?? [])
        .filter(isSeedableWaitlistEntry)
        .map((entry) => entry.leagueId),
    ),
  ];
}

/**
 * Inserts any active/offered waitlist leagues that are missing from the list,
 * ahead of existing entries (then re-applies the play-in clamp).
 * Returns the same array reference when nothing needs to be added.
 */
export function mergeActiveWaitlistLeagues(
  priorities: LeaguePriorityInput[],
  payload: RegistrationLeagueCatalogPayload,
  options?: PriorityListOptions,
): LeaguePriorityInput[] {
  const allowed = allowedLeagueIds(payload.leagues, options?.freeLeaguesOnly);
  const catalogIds = new Set(payload.leagues.map((league) => league.id));
  const listed = new Set(priorities.map((priority) => priority.leagueId));
  const missingWaitlistLeagueIds = [
    ...new Set(
      (payload.existingWaitlistEntries ?? [])
        .filter(isSeedableWaitlistEntry)
        .map((entry) => entry.leagueId)
        .filter(
          (leagueId) =>
            catalogIds.has(leagueId) && !listed.has(leagueId) && (allowed == null || allowed.has(leagueId)),
        ),
    ),
  ];
  const filtered = filterPrioritiesToAllowedLeagues(priorities, payload.leagues, options?.freeLeaguesOnly);
  if (missingWaitlistLeagueIds.length === 0) return filtered;
  const additions = missingWaitlistLeagueIds.map((leagueId, index) => ({
    leagueId,
    priorityRank: index + 1,
  }));
  const existing = filtered.map((priority, index) => ({
    ...priority,
    priorityRank: additions.length + index + 1,
  }));
  return normalizePriorityOrder([...additions, ...existing], payload.leagues);
}

/**
 * Adds waitlist leagues that appeared since the last catalog snapshot. Already
 * known waitlist leagues are left off if the registrant removed them, so a
 * catalog refresh or returning from review cannot put them back.
 */
export function mergeNewlyJoinedWaitlistLeagues(
  priorities: LeaguePriorityInput[],
  payload: RegistrationLeagueCatalogPayload,
  previouslyKnownWaitlistLeagueIds: ReadonlySet<number>,
  options?: PriorityListOptions,
): LeaguePriorityInput[] {
  const newEntries = (payload.existingWaitlistEntries ?? []).filter(
    (entry) => isSeedableWaitlistEntry(entry) && !previouslyKnownWaitlistLeagueIds.has(entry.leagueId),
  );
  return mergeActiveWaitlistLeagues(
    priorities,
    { ...payload, existingWaitlistEntries: newEntries },
    options,
  );
}

type ExistingDeclaredTeamSummary = {
  onExistingTeam?: boolean;
  existingTeam?: { members: Array<{ memberId?: number | null; pendingName?: string | null }> } | null;
};

function existingDeclaredTeamEntries(
  payload: RegistrationLeagueCatalogPayload,
): Array<[number, ExistingDeclaredTeamSummary]> {
  return [
    ...Object.entries(payload.playInEntry ?? {}),
    ...Object.entries(payload.byotEntry ?? {}),
  ].map(([key, summary]) => [Number(key), summary]);
}

/** Play-in or BYOT leagues the registrant is already a declared teammate on. */
export function seedableExistingPlayInTeamLeagueIds(
  payload: RegistrationLeagueCatalogPayload,
  options?: PriorityListOptions,
): number[] {
  const allowed = allowedLeagueIds(payload.leagues, options?.freeLeaguesOnly);
  const catalogIds = new Set(payload.leagues.map((league) => league.id));
  const ids: number[] = [];
  for (const [leagueId, summary] of existingDeclaredTeamEntries(payload)) {
    if (!summary?.onExistingTeam || !summary.existingTeam) continue;
    if (!catalogIds.has(leagueId)) continue;
    if (allowed != null && !allowed.has(leagueId)) continue;
    ids.push(leagueId);
  }
  return ids;
}

/**
 * Copies an existing play-in entry team's members onto a priority roster.
 * The registering curler is omitted from placements; they occupy a locked pill.
 */
export function priorityRosterFromPlayInTeamMembers(
  members: Array<{ memberId?: number | null; pendingName?: string | null }>,
  registeringMemberId?: number | null,
): {
  teamRosterPlacements: Array<{ memberId: number }>;
  byotTeammateText: string | null;
} {
  const teamRosterPlacements: Array<{ memberId: number }> = [];
  const pendingNames: string[] = [];
  for (const member of members) {
    if (member.memberId != null && member.memberId !== registeringMemberId) {
      teamRosterPlacements.push({ memberId: member.memberId });
      continue;
    }
    const pendingName = member.pendingName?.trim();
    if (pendingName) pendingNames.push(pendingName);
  }
  return {
    teamRosterPlacements,
    byotTeammateText: pendingNames.length > 0 ? pendingNames.join('\n') : null,
  };
}

export function applyExistingPlayInTeamRosterIfEmpty(
  priorities: LeaguePriorityInput[],
  leagueId: number,
  team: { members: Array<{ memberId?: number | null; pendingName?: string | null }> },
  registeringMemberId?: number | null,
): LeaguePriorityInput[] {
  return priorities.map((priority) => {
    if (priority.leagueId !== leagueId) return priority;
    if (priorityHasLinkedMemberRoster(priority)) return priority;
    return { ...priority, ...priorityRosterFromPlayInTeamMembers(team.members, registeringMemberId) };
  });
}

/**
 * Pre-fills empty play-in and BYOT (e.g. Doubles) league rosters with the
 * registrant's team from the prior session when nobody on that team has
 * declared a team yet this session. Existing declared teams and
 * already-populated rosters are left untouched.
 */
export function applyPriorSessionPlayInTeamRosters(
  priorities: LeaguePriorityInput[],
  payload: RegistrationLeagueCatalogPayload,
  registeringMemberId?: number | null,
): LeaguePriorityInput[] {
  let changed = false;
  const next = priorities.map((priority) => {
    const summary = payload.playInEntry?.[priority.leagueId] ?? payload.byotEntry?.[priority.leagueId];
    if (!summary || summary.onExistingTeam || !summary.priorSessionTeam) return priority;
    if (summary.priorSessionTeam.members.length === 0) return priority;
    if (priorityHasDeclaredRoster(priority)) return priority;
    const prefill = priorityRosterFromPlayInTeamMembers(summary.priorSessionTeam.members, registeringMemberId);
    if (prefill.teamRosterPlacements.length === 0 && !prefill.byotTeammateText) return priority;
    changed = true;
    return { ...priority, ...prefill };
  });
  return changed ? next : priorities;
}

/**
 * Inserts play-in or BYOT leagues the registrant was already declared onto, and
 * fills an empty roster from that existing team. Saved rosters are left as-is.
 * Returns the same array reference when nothing needs to change.
 */
export function mergeExistingPlayInTeamLeagues(
  priorities: LeaguePriorityInput[],
  payload: RegistrationLeagueCatalogPayload,
  options?: PriorityListOptions,
): LeaguePriorityInput[] {
  const missingLeagueIds = seedableExistingPlayInTeamLeagueIds(payload, options).filter(
    (leagueId) => !priorities.some((priority) => priority.leagueId === leagueId),
  );
  const filtered = filterPrioritiesToAllowedLeagues(priorities, payload.leagues, options?.freeLeaguesOnly);
  let next = filtered;
  if (missingLeagueIds.length > 0) {
    const additions = missingLeagueIds.map((leagueId, index) => ({
      leagueId,
      priorityRank: index + 1,
    }));
    const existing = filtered.map((priority, index) => ({
      ...priority,
      priorityRank: additions.length + index + 1,
    }));
    next = normalizePriorityOrder([...additions, ...existing], payload.leagues);
  }

  const summaryByLeagueId = new Map(existingDeclaredTeamEntries(payload));
  let filledRoster = false;
  next = next.map((priority) => {
    const summary = summaryByLeagueId.get(priority.leagueId);
    if (!summary?.onExistingTeam || !summary.existingTeam) return priority;
    if (priorityHasLinkedMemberRoster(priority)) return priority;
    filledRoster = true;
    return {
      ...priority,
      ...priorityRosterFromPlayInTeamMembers(summary.existingTeam.members),
    };
  });
  if (missingLeagueIds.length === 0 && !filledRoster) return filtered;
  return next;
}

/**
 * Adds declared-team leagues that became existing-team memberships since the last
 * catalog snapshot. Already-known ones stay off the list if the registrant
 * removed them during this visit.
 */
export function mergeNewlyDiscoveredPlayInTeamLeagues(
  priorities: LeaguePriorityInput[],
  payload: RegistrationLeagueCatalogPayload,
  previouslyKnownExistingTeamLeagueIds: ReadonlySet<number>,
  options?: PriorityListOptions,
): LeaguePriorityInput[] {
  const discoveredPlayIn: NonNullable<RegistrationLeagueCatalogPayload['playInEntry']> = {};
  const discoveredByot: NonNullable<RegistrationLeagueCatalogPayload['byotEntry']> = {};
  for (const [key, summary] of Object.entries(payload.playInEntry ?? {})) {
    const leagueId = Number(key);
    if (!summary?.onExistingTeam || !summary.existingTeam) continue;
    if (previouslyKnownExistingTeamLeagueIds.has(leagueId)) continue;
    discoveredPlayIn[leagueId] = summary;
  }
  for (const [key, summary] of Object.entries(payload.byotEntry ?? {})) {
    const leagueId = Number(key);
    if (!summary?.onExistingTeam || !summary.existingTeam) continue;
    if (previouslyKnownExistingTeamLeagueIds.has(leagueId)) continue;
    discoveredByot[leagueId] = summary;
  }
  if (Object.keys(discoveredPlayIn).length === 0 && Object.keys(discoveredByot).length === 0) {
    return priorities;
  }
  return mergeExistingPlayInTeamLeagues(
    priorities,
    { ...payload, playInEntry: discoveredPlayIn, byotEntry: discoveredByot },
    options,
  );
}

/** How many existing-team leagues hydrate added that were not already listed or last-session seeded. */
export function addedExistingPlayInTeamCount(
  payload: RegistrationLeagueCatalogPayload,
  nextPriorities: LeaguePriorityInput[],
): number {
  const previouslyListed = new Set(
    payload.priorities.length > 0
      ? payload.priorities.map((priority) => priority.leagueId)
      : payload.priorSeasonLeagueIds,
  );
  const summaryByLeagueId = new Map(existingDeclaredTeamEntries(payload));
  return nextPriorities.filter((priority) => {
    const summary = summaryByLeagueId.get(priority.leagueId);
    return Boolean(summary?.onExistingTeam && summary.existingTeam && !previouslyListed.has(priority.leagueId));
  }).length;
}

/** Raises the desired count so auto-seeded existing play-in teams are not immediately superfluous. */
export function bumpDesiredLeagueCount(baseCount: number | null, addedCount: number): number | null {
  if (addedCount <= 0) return baseCount;
  const next = Math.min(MAX_DESIRED_LEAGUE_COUNT, Math.max(0, baseCount ?? 0) + addedCount);
  return next > 0 ? next : null;
}

/** "Monday", "Monday and Tuesday", or "Monday, Tuesday, and Wednesday". */
export function formatConjunctionList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

/**
 * Active or offered waitlists whose leagues are in this session's catalog but
 * not on the current priority list. Submitting without them auto-declines.
 */
export function omittedWaitlistLeagues(
  payload: RegistrationLeagueCatalogPayload,
  priorities: LeaguePriorityInput[],
): LeagueCatalogItem[] {
  const listed = new Set(priorities.map((priority) => priority.leagueId));
  const byId = leagueById(payload.leagues);
  return seedableWaitlistLeagueIds(payload)
    .filter((leagueId) => !listed.has(leagueId))
    .map((leagueId) => byId[leagueId])
    .filter((league): league is LeagueCatalogItem => league != null);
}

/**
 * Initial "how many leagues do you want" value. Uses a saved answer when
 * present; otherwise last-session participation (not waitlist seeds), or 1
 * when the registrant did not play any leagues last session.
 */
export function defaultDesiredLeagueCount(
  payload: RegistrationLeagueCatalogPayload,
  options?: PriorityListOptions,
): number | null {
  const leagues = leagueById(payload.leagues);
  const priorSeasonLeagueIds = payload.priorSeasonLeagueIds.filter((leagueId) => {
    const league = leagues[leagueId];
    if (!league || league.isJuniorRecreational === true) return false;
    if (options?.freeLeaguesOnly && !isFreeLeague(league)) return false;
    return true;
  });
  if (payload.desiredLeagueCount != null) {
    if (!options?.freeLeaguesOnly) return payload.desiredLeagueCount;
    const freeSavedCount = payload.priorities.filter((priority) => isFreeLeague(leagues[priority.leagueId])).length;
    const cap = Math.max(priorSeasonLeagueIds.length, freeSavedCount);
    if (cap <= 0) return null;
    return Math.min(payload.desiredLeagueCount, cap, MAX_DESIRED_LEAGUE_COUNT);
  }
  const priorSeasonCount = priorSeasonLeagueIds.length;
  if (priorSeasonCount <= 0) return 1;
  return Math.min(priorSeasonCount, MAX_DESIRED_LEAGUE_COUNT);
}

export function addPriority(
  priorities: LeaguePriorityInput[],
  leagueId: number,
  leagues: LeagueCatalogItem[],
): LeaguePriorityInput[] {
  if (priorities.some((priority) => priority.leagueId === leagueId)) return priorities;
  return normalizePriorityOrder([...priorities, { leagueId, priorityRank: priorities.length + 1 }], leagues);
}

/** Puts a league at the top of the priority list (play-in clamp may still lift play-in leagues). */
export function addPriorityAtTop(
  priorities: LeaguePriorityInput[],
  leagueId: number,
  leagues: LeagueCatalogItem[],
): LeaguePriorityInput[] {
  if (priorities.some((priority) => priority.leagueId === leagueId)) return priorities;
  return normalizePriorityOrder([{ leagueId, priorityRank: 1 }, ...priorities], leagues);
}

export function removePriority(
  priorities: LeaguePriorityInput[],
  leagueId: number,
  leagues: LeagueCatalogItem[],
): LeaguePriorityInput[] {
  return normalizePriorityOrder(
    priorities.filter((priority) => priority.leagueId !== leagueId),
    leagues,
  );
}

export function reorderPriorities(
  ordered: LeaguePriorityInput[],
  leagues: LeagueCatalogItem[],
): LeaguePriorityInput[] {
  return normalizePriorityOrder(
    ordered.map((priority, index) => ({ ...priority, priorityRank: index + 1 })),
    leagues,
  );
}

export function updatePriorityRoster(
  priorities: LeaguePriorityInput[],
  leagueId: number,
  update: Partial<Pick<LeaguePriorityInput, 'byotTeammateText' | 'teamRosterPlacements'>>,
): LeaguePriorityInput[] {
  return priorities.map((priority) =>
    priority.leagueId === leagueId ? { ...priority, ...update } : priority,
  );
}

/** Leagues the registrant may still add: eligible, in session, and not already listed. */
export function availableLeaguesToAdd(input: {
  leagues: LeagueCatalogItem[];
  priorities: LeaguePriorityInput[];
  isEligible: (league: LeagueCatalogItem) => boolean;
}): LeagueCatalogItem[] {
  const listed = new Set(input.priorities.map((priority) => priority.leagueId));
  return input.leagues.filter((league) => !listed.has(league.id) && input.isEligible(league));
}

/**
 * Leagues from last session that are neither on the list nor answered with a
 * sabbatical or drop. Registration cannot be submitted while any remain.
 */
export function undecidedPriorLeagueIds(input: {
  priorSeasonLeagueIds: number[];
  priorities: LeaguePriorityInput[];
  priorLeagueDecisions: PriorLeagueDecision[];
  leagues?: LeagueCatalogItem[];
}): number[] {
  const decided = new Set([
    ...input.priorities.map((priority) => priority.leagueId),
    ...input.priorLeagueDecisions.map((decision) => decision.leagueId),
  ]);
  const juniorRecreationalIds = new Set(
    (input.leagues ?? []).filter((league) => league.isJuniorRecreational === true).map((league) => league.id),
  );
  return input.priorSeasonLeagueIds.filter(
    (leagueId) => !decided.has(leagueId) && !juniorRecreationalIds.has(leagueId),
  );
}

/**
 * Paid last-session leagues that cannot stay on a basic-ice priority list.
 * The registrant must sabbatical or drop each one; decided rows stay so the
 * choice can be changed.
 */
export function paidPriorLeaguesOffList(input: {
  priorSeasonLeagueIds: number[];
  priorities: LeaguePriorityInput[];
  priorLeagueDecisions: PriorLeagueDecision[];
  leagues: LeagueCatalogItem[];
}): LeagueCatalogItem[] {
  const onPriority = new Set(input.priorities.map((priority) => priority.leagueId));
  const leagues = leagueById(input.leagues);
  return input.priorSeasonLeagueIds.flatMap((leagueId) => {
    if (onPriority.has(leagueId)) return [];
    const league = leagues[leagueId];
    if (!league || isFreeLeague(league) || league.isJuniorRecreational === true) return [];
    return [league];
  });
}

/**
 * Last-session leagues the registrant can take a sabbatical from. Used when they
 * are not building a priority list (sabbatical-only registration).
 */
export function sabbaticalEligiblePriorLeagues(input: {
  priorSeasonLeagueIds: number[];
  leagues: LeagueCatalogItem[];
}): LeagueCatalogItem[] {
  const leagues = leagueById(input.leagues);
  return input.priorSeasonLeagueIds.flatMap((leagueId) => {
    const league = leagues[leagueId];
    if (!league || !isSabbaticalEligibleLeague(league)) return [];
    return [league];
  });
}

/**
 * Starting sabbatical/drop answers for sabbatical-only registration: drop last
 * session leagues that cannot take a sabbatical, and extend continuing
 * sabbaticals that still can, up to the simultaneous limit.
 */
export function defaultSabbaticalOnlyDecisions(input: {
  priorSeasonLeagueIds: number[];
  priorLeagueDecisions: PriorLeagueDecision[];
  continuingSabbaticals: ContinuingSabbaticalSummary[];
  leagues: LeagueCatalogItem[];
}): PriorLeagueDecision[] {
  const leagues = leagueById(input.leagues);
  const byLeagueId = new Map<number, PriorLeagueDecision>();
  for (const decision of input.priorLeagueDecisions) {
    byLeagueId.set(decision.leagueId, decision);
  }

  for (const leagueId of input.priorSeasonLeagueIds) {
    if (byLeagueId.has(leagueId)) continue;
    if (!isSabbaticalEligibleLeague(leagues[leagueId])) {
      byLeagueId.set(leagueId, { leagueId, decision: 'drop' });
    }
  }

  let sabbaticalCount = [...byLeagueId.values()].filter((entry) => entry.decision === 'sabbatical').length;
  for (const continuing of input.continuingSabbaticals) {
    if (byLeagueId.has(continuing.leagueId)) continue;
    if (!continuing.canExtend) continue;
    if (sabbaticalCount >= MAX_SIMULTANEOUS_SABBATICALS) continue;
    byLeagueId.set(continuing.leagueId, { leagueId: continuing.leagueId, decision: 'sabbatical' });
    sabbaticalCount += 1;
  }

  return [...byLeagueId.values()];
}

/**
 * A row in the sabbatical list under Add a league: either a sabbatical just
 * chosen when removing a return-right league, or a prior-session sabbatical
 * that still needs extend / return / drop.
 */
export type SabbaticalListEntry = {
  leagueId: number;
  leagueName: string;
  sabbaticalFeeMinor: number;
  kind: 'indicated' | 'continuing';
  canExtend: boolean;
  extensionBlockedMessage: string | null;
  partnerMemberId?: number | null;
  partnerName?: string | null;
  isDoublesTeam?: boolean;
  /**
   * Continuing rows keep radios selected: return (on priority list), sabbatical,
   * drop, or null when still undecided. Indicated rows are always sabbatical.
   */
  decision: 'sabbatical' | 'drop' | 'return' | null;
};

/**
 * Continuing sabbaticals that are neither on the priority list nor answered
 * with sabbatical or drop. Mirrors server `validateContinuingSabbaticalDecisions`.
 */
export function undecidedContinuingSabbaticalIds(input: {
  continuingSabbaticals: ContinuingSabbaticalSummary[];
  priorities: LeaguePriorityInput[];
  priorLeagueDecisions: PriorLeagueDecision[];
}): number[] {
  const resolved = new Set([
    ...input.priorities.map((priority) => priority.leagueId),
    ...input.priorLeagueDecisions.map((decision) => decision.leagueId),
  ]);
  return input.continuingSabbaticals
    .filter((entry) => !resolved.has(entry.leagueId))
    .map((entry) => entry.leagueId);
}

/**
 * Sabbaticals to show below Add a league. Continuing rows stay visible after
 * return / extend / drop so the radio selection can remain. Indicated rows are
 * omitted once cashed back onto the priority list.
 */
export function sabbaticalListEntries(input: {
  continuingSabbaticals: ContinuingSabbaticalSummary[];
  priorLeagueDecisions: PriorLeagueDecision[];
  priorities: LeaguePriorityInput[];
  leagues: LeagueCatalogItem[];
  defaultSabbaticalFeeMinor: number;
  priorDoublesPartnerByLeagueId?: Record<number, { memberId: number; name: string | null }>;
}): SabbaticalListEntry[] {
  const onPriority = new Set(input.priorities.map((priority) => priority.leagueId));
  const decisionByLeagueId = new Map(
    input.priorLeagueDecisions.map((decision) => [decision.leagueId, decision.decision]),
  );
  const leagueMap = new Map(input.leagues.map((league) => [league.id, league]));
  const entries: SabbaticalListEntry[] = [];
  const seen = new Set<number>();

  for (const continuing of input.continuingSabbaticals) {
    seen.add(continuing.leagueId);
    const league = leagueMap.get(continuing.leagueId);
    const isDoublesTeam = isDoublesTeamSabbaticalLeague(league);
    const recorded = decisionByLeagueId.get(continuing.leagueId);
    let decision: SabbaticalListEntry['decision'] = null;
    if (isDoublesTeam && recorded === 'sabbatical') {
      decision = 'sabbatical';
    } else if (onPriority.has(continuing.leagueId)) {
      decision = 'return';
    } else if (recorded === 'sabbatical' || recorded === 'drop') {
      decision = recorded;
    }
    entries.push({
      leagueId: continuing.leagueId,
      leagueName: continuing.leagueName,
      sabbaticalFeeMinor: continuing.sabbaticalFeeMinor,
      kind: 'continuing',
      canExtend: continuing.canExtend,
      extensionBlockedMessage: continuing.extensionBlockedMessage,
      ...(isDoublesTeam
        ? {
            partnerMemberId: continuing.partnerMemberId ?? null,
            partnerName: continuing.partnerName ?? null,
            isDoublesTeam: true,
          }
        : {}),
      decision,
    });
  }

  for (const prior of input.priorLeagueDecisions) {
    if (prior.decision !== 'sabbatical') continue;
    const league = leagueMap.get(prior.leagueId);
    const isDoublesTeam = isDoublesTeamSabbaticalLeague(league);
    if ((!isDoublesTeam && onPriority.has(prior.leagueId)) || seen.has(prior.leagueId)) continue;
    seen.add(prior.leagueId);
    const priorPartner = input.priorDoublesPartnerByLeagueId?.[prior.leagueId];
    entries.push({
      leagueId: prior.leagueId,
      leagueName: league?.name ?? 'League',
      sabbaticalFeeMinor: input.defaultSabbaticalFeeMinor,
      kind: 'indicated',
      canExtend: true,
      extensionBlockedMessage: null,
      ...(isDoublesTeam
        ? {
            partnerMemberId: priorPartner?.memberId ?? null,
            partnerName: priorPartner?.name ?? null,
            isDoublesTeam: true,
          }
        : {}),
      decision: 'sabbatical',
    });
  }

  return entries;
}

/**
 * Play-in leagues whose declared roster meets the minimum to continue but is
 * still short of a full team. Continuing prompts a confirmation that the
 * coordinator will try to help fill the team with no guarantee.
 */
export function incompletePlayInLeagueNames(
  priorities: LeaguePriorityInput[],
  leagues: LeagueCatalogItem[],
  registeringCurlerMemberId: number | null,
): string[] {
  const leagueById = new Map(leagues.map((league) => [league.id, league]));
  const names: string[] = [];
  for (const priority of priorities) {
    const league = leagueById.get(priority.leagueId);
    if (!league?.isPlayInBased) continue;
    const expectedSize = expectedByotRosterSize(league);
    if (expectedSize == null) continue;
    const size = countPriorityRoster(priority, registeringCurlerMemberId).total;
    const minSize = Math.min(MIN_PLAY_IN_ROSTER_SIZE, expectedSize);
    if (size >= minSize && size < expectedSize) {
      names.push(league.name);
    }
  }
  return names;
}

/**
 * Play-in leagues must stay above every other league. Used by drag-and-drop so
 * the live preview cannot cross that boundary. Bring-your-own-team leagues that
 * are not play-in based may mix with standard leagues.
 */
export function canReorderPriorityDrop(
  active: LeaguePriorityInput,
  over: LeaguePriorityInput,
  leagues: LeagueCatalogItem[],
): boolean {
  const byId = leagueById(leagues);
  const activeIsPlayIn = byId[active.leagueId]?.isPlayInBased === true;
  const overIsPlayIn = byId[over.leagueId]?.isPlayInBased === true;
  return activeIsPlayIn === overIsPlayIn;
}

/** Whether a priority entry can move one step in the given direction without crossing the play-in boundary. */
export function canMovePriority(
  priorities: LeaguePriorityInput[],
  leagueId: number,
  direction: 'up' | 'down',
  leagues: LeagueCatalogItem[],
): boolean {
  const index = priorities.findIndex((priority) => priority.leagueId === leagueId);
  if (index < 0) return false;
  const swapIndex = direction === 'up' ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= priorities.length) return false;
  return canReorderPriorityDrop(priorities[index]!, priorities[swapIndex]!, leagues);
}

const PLAY_IN_ORDER_TOOLTIP = 'Play-in leagues must be prioritized higher than other leagues.';

/**
 * Hover text for the move up/down control. Explains the play-in boundary when
 * that is what blocks the move; otherwise omit a tooltip on disabled buttons.
 */
export function priorityMoveButtonTitle(
  priorities: LeaguePriorityInput[],
  leagueId: number,
  direction: 'up' | 'down',
  leagues: LeagueCatalogItem[],
  leagueName: string,
): string | undefined {
  const index = priorities.findIndex((priority) => priority.leagueId === leagueId);
  if (index < 0) return undefined;
  const swapIndex = direction === 'up' ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= priorities.length) {
    // Already at the end of the list — no extra explanation.
    return undefined;
  }
  if (canReorderPriorityDrop(priorities[index]!, priorities[swapIndex]!, leagues)) {
    return direction === 'up' ? `Move ${leagueName} up` : `Move ${leagueName} down`;
  }
  return direction === 'up'
    ? `Cannot move up. ${PLAY_IN_ORDER_TOOLTIP}`
    : `Cannot move down. ${PLAY_IN_ORDER_TOOLTIP}`;
}

/** Swaps a priority entry one step up or down when the move stays inside its block. */
export function movePriorityInList(
  priorities: LeaguePriorityInput[],
  leagueId: number,
  direction: 'up' | 'down',
  leagues: LeagueCatalogItem[],
): LeaguePriorityInput[] {
  if (!canMovePriority(priorities, leagueId, direction, leagues)) return priorities;
  const index = priorities.findIndex((priority) => priority.leagueId === leagueId);
  const swapIndex = direction === 'up' ? index - 1 : index + 1;
  const next = [...priorities];
  const current = next[index]!;
  next[index] = next[swapIndex]!;
  next[swapIndex] = current;
  return reorderPriorities(next, leagues);
}

type ByotGuaranteedReturnCaveatLeague = Pick<LeagueCatalogItem, 'isPlayInBased'> &
  Partial<Pick<LeagueCatalogItem, 'leagueType' | 'format'>>;

type ByotGuaranteedReturnCaveatOptions = {
  /** Listed on a teammate's already-declared pair; that partner already chose this league. */
  onExistingTeam?: boolean;
};

/** Non-play-in BYOT guaranteed returns carry a teammate-priority caveat. */
export function isByotGuaranteedReturnCaveat(
  label: LeaguePriorityGuaranteeLabel | null | undefined,
  league: ByotGuaranteedReturnCaveatLeague | undefined,
  options?: ByotGuaranteedReturnCaveatOptions,
): league is ByotGuaranteedReturnCaveatLeague {
  if (
    label !== 'guaranteed_return' ||
    league?.leagueType !== 'bring_your_own_team' ||
    league.isPlayInBased === true
  ) {
    return false;
  }
  // Doubles: the only partner already declared this pair. Teams can still have
  // other teammates who have not registered, so those keep the caveat.
  if (options?.onExistingTeam === true && league.format === 'doubles') return false;
  return true;
}

export function byotGuaranteedReturnFootnote(
  league: Pick<ByotGuaranteedReturnCaveatLeague, 'format'>,
): string {
  return league.format === 'doubles'
    ? '* Doubles partner must also choose this league as their first or second priority.'
    : '* All teammates must also choose this league as their first or second priority.';
}

export function byotGuaranteedReturnFootnoteId(
  league: Pick<ByotGuaranteedReturnCaveatLeague, 'format'>,
  idPrefix: string,
): string {
  return `${idPrefix}-${league.format === 'doubles' ? 'doubles' : 'teams'}`;
}

/** One footnote per doubles/teams caveat that appears on the current list. */
export function byotGuaranteedReturnFootnotes(
  entries: Array<{
    label: LeaguePriorityGuaranteeLabel | null | undefined;
    league: ByotGuaranteedReturnCaveatLeague | undefined;
    onExistingTeam?: boolean;
  }>,
  idPrefix: string,
): Array<{ id: string; text: string }> {
  const seen = new Set<string>();
  const footnotes: Array<{ id: string; text: string }> = [];
  for (const entry of entries) {
    if (!entry.league || !isByotGuaranteedReturnCaveat(entry.label, entry.league, entry)) continue;
    const id = byotGuaranteedReturnFootnoteId(entry.league, idPrefix);
    if (seen.has(id)) continue;
    seen.add(id);
    footnotes.push({ id, text: byotGuaranteedReturnFootnote(entry.league) });
  }
  return footnotes;
}

export function guaranteeChipLabel(
  label: LeaguePriorityGuaranteeLabel,
  league?: ByotGuaranteedReturnCaveatLeague,
  options?: ByotGuaranteedReturnCaveatOptions,
): string {
  const text = leaguePriorityGuaranteeLabelText(label, league);
  return isByotGuaranteedReturnCaveat(label, league, options) ? `${text}*` : text;
}

/** Leftover spots without a waitlist or guarantee still show their derived status. */
export function shouldShowGuaranteeChip(
  label: LeaguePriorityGuaranteeLabel | null | undefined,
): label is LeaguePriorityGuaranteeLabel {
  return label != null;
}

/** League roster chips skip play-in entries that depend on Tuesday League Rules. */
export function shouldShowRosterGuaranteeChip(
  label: LeaguePriorityGuaranteeLabel | null | undefined,
): label is LeaguePriorityGuaranteeLabel {
  return shouldShowGuaranteeChip(label) && label !== 'play_in_rules_dependent';
}

export function guaranteeChipClassName(label: LeaguePriorityGuaranteeLabel): string {
  if (label === 'guaranteed_return' || label === 'available') return 'bg-emerald-100 text-emerald-900';
  if (label === 'temporary_spot_available') return 'bg-teal-100 text-teal-900';
  if (label === 'awaiting_roster_entry') return 'bg-yellow-100 text-yellow-900';
  if (label === 'guaranteed_fallback' || label === 'play_in_rules_dependent') return 'bg-sky-100 text-sky-900';
  if (label === 'waitlisted') return 'bg-amber-100 text-amber-900';
  if (label === 'superfluous') return 'bg-rose-100 text-rose-900';
  return 'bg-gray-100 text-gray-800';
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 4 → "4th". */
export function formatPriorityOrdinal(rank: number): string {
  const remainder = rank % 100;
  if (remainder >= 11 && remainder <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

/** Roster-page chip text. Subject-to-availability includes the list rank. */
export function rosterGuaranteeChipLabel(
  label: LeaguePriorityGuaranteeLabel,
  priorityRank?: number | null,
  league?: ByotGuaranteedReturnCaveatLeague,
): string {
  const text = guaranteeChipLabel(label, league);
  if (label === 'subject_to_availability' && priorityRank != null && priorityRank > 0) {
    return `${text} (${formatPriorityOrdinal(priorityRank)} priority)`;
  }
  return text;
}

export const U3_LEAGUE_REGISTRATION_NOTICE =
  'The U3 League is not planned to be offered in the Fall 2027 session. If you are leaving a different league to play in the U3 League, please consider taking a sabbatical if you might want to rejoin that league in the fall.';

export function isU3League(league: Pick<LeagueCatalogItem, 'name'> | null | undefined): boolean {
  if (!league?.name) return false;
  return /\bu3\b|\bunder[- ]3\b/i.test(league.name);
}

export function isSaturdayInstructionalLeague(
  league: Pick<LeagueCatalogItem, 'name' | 'format'> | null | undefined,
): boolean {
  if (!league?.name) return false;
  return /saturday/i.test(league.name) && (/instructional/i.test(league.name) || league.format === 'instructional');
}

export function sessionOffersSaturdayInstructional(
  leagues: Array<Pick<LeagueCatalogItem, 'name' | 'format'>> | null | undefined,
): boolean {
  return (leagues ?? []).some((league) => isSaturdayInstructionalLeague(league));
}
