/**
 * League priority evaluation.
 *
 * A registrant tells us two things: how many leagues they want to play in, and
 * an ordered list of leagues, most wanted first. Everything else — which spots
 * are guaranteed, which go on a waitlist, what we can bill now — is derived
 * from those two facts plus the registrant's return rights.
 *
 * See docs/registration/league-priority.md for the product rules.
 */
import {
  clampPriorityOrder,
  countPriorityRoster,
  expectedByotRosterSize,
  isPriorityOrderClamped,
  labelPriorityEntries,
  memberIdsFromExistingByotTeam,
  overlayExistingByotTeamRoster,
  pendingRosterNames,
  priorityHasDeclaredRoster,
  priorityRosterAllReturning,
  priorityRosterIsComplete,
  priorityRosterMeetsPlayInMinimum,
  resolveDesiredLeagueCount,
  guaranteeBudgetFor,
  immediateChargeEntries,
  isGuaranteedLabel,
  leagueHasTemporaryFillVacancy,
  leagueHasVacancies,
  MAX_DESIRED_LEAGUE_COUNT,
  MAX_PROTECTED_CLAIMS,
  MAX_SIMULTANEOUS_SABBATICALS,
  MIN_PLAY_IN_ROSTER_SIZE,
  playInDraftJoinsIncompleteTeam,
  type LabeledPriorityEntry,
  type LeaguePriorityGuaranteeLabel,
  type PriorityLabelCandidate,
} from './leaguePriorityRules.js';
import {
  blockingError,
  createDecision,
  type BusinessDecision,
  type DecisionMessage,
  type RegistrationReasonCode,
} from './registrationDecisionTypes.js';
import { experienceAllowsBasicIcePrivileges } from './registrationAgeExperience.js';
import { validateLeagueEligibility, validateRegistrationIsOpen, validateSpareOnlyEligibility } from './registrationEligibility.js';
import { evaluateSabbaticalEligibility, findRelevantSabbatical } from './registrationReturningRights.js';
import {
  findAlreadyRegisteredTeamSabbatical,
  findContinuingDoublesSabbaticalForReturn,
  isDoublesTeamSabbaticalLeague,
  isPriorityKeepOrLeaveLeague,
  listTeamSabbaticalsAlreadyRegistered,
  validateContinuingSabbaticalDecisions,
} from './registrationSabbaticalContinuity.js';
import {
  getLeague,
  orderedPriorities,
  type LeagueConfig,
  type LeaguePriorityInput,
  type PlayInEntryContext,
  type RegistrationContext,
  type RegistrationSelectionInput,
} from './registrationContext.js';

export {
  clampPriorityOrder,
  countPriorityRoster,
  expectedByotRosterSize,
  isGuaranteedLabel,
  isPriorityOrderClamped,
  pendingRosterNames,
  priorityHasDeclaredRoster,
  priorityRosterAllReturning,
  MAX_DESIRED_LEAGUE_COUNT,
  MAX_PROTECTED_CLAIMS,
  MAX_SIMULTANEOUS_SABBATICALS,
  MIN_PLAY_IN_ROSTER_SIZE,
};

// ---------------------------------------------------------------------------
// Return rights
// ---------------------------------------------------------------------------

/**
 * Whether the registrant holds a return right for this league, ignoring rank and
 * budget. For a standard league this is prior participation or a sabbatical
 * right. Play-in leagues are never guaranteed at registration time.
 */
export function hasReturnRight(context: RegistrationContext, priority: LeaguePriorityInput): boolean {
  const league = getLeague(context, priority.leagueId);
  if (!league) return false;
  if (league.isPlayInBased) return false;
  if (context.registrationState !== 'priority') return false;
  if (!context.registrant.isReturningMember) return false;

  if (league.predecessorLeagueId == null) return false;
  // When a doubles team is on sabbatical for this session (registered by either
  // partner), registering a different doubles team does NOT carry a guaranteed
  // return right.
  if (isDoublesTeamSabbaticalLeague(league)) {
    const hasCurrentSessionTeamSabbatical =
      findAlreadyRegisteredTeamSabbatical(context, league) !== undefined ||
      context.selections.some(
        (selection) => selection.selectionType === 'sabbatical' && selection.leagueId === league.id,
      );
    if (hasCurrentSessionTeamSabbatical) return false;
  }
  if (context.participatedLeagueIds.includes(league.predecessorLeagueId)) return true;
  return findRelevantSabbatical(context, league) !== undefined;
}

/**
 * Count of sabbaticals for this session: sabbatical selections on the current
 * registration plus doubles team sabbaticals already registered by a partner
 * (counts toward the 2-sabbatical limit for both teammates).
 */
export function sabbaticalClaimCount(context: RegistrationContext): number {
  const leagueIds = new Set<number>();
  let untypedCount = 0;
  for (const selection of context.selections) {
    if (selection.selectionType !== 'sabbatical') continue;
    if (selection.leagueId != null) {
      leagueIds.add(selection.leagueId);
    } else {
      untypedCount += 1;
    }
  }
  for (const teamSabbatical of listTeamSabbaticalsAlreadyRegistered(context)) {
    leagueIds.add(teamSabbatical.leagueId);
  }
  return leagueIds.size + untypedCount;
}

export function resolvedDesiredLeagueCount(context: RegistrationContext): number {
  return resolveDesiredLeagueCount(context.desiredLeagueCount);
}

export function guaranteeBudget(context: RegistrationContext): number {
  return guaranteeBudgetFor(resolvedDesiredLeagueCount(context), {
    isLifetimeMember: context.registrant.hasLifetimeMembership === true,
  });
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

export type LeaguePriorityEntryEvaluation = LabeledPriorityEntry;

export type LeaguePriorityEvaluation = {
  desiredLeagueCount: number;
  guaranteeBudget: number;
  entries: LeaguePriorityEntryEvaluation[];
  guaranteedCount: number;
  quotaGuaranteedCount: number;
  confirmedLeagueFeeMinor: number;
  maximumLeagueFeeMinor: number;
};

export function evaluateLeaguePriorities(context: RegistrationContext): LeaguePriorityEvaluation {
  const candidates: PriorityLabelCandidate[] = orderedPriorities(context).map((priority) => {
    const league = getLeague(context, priority.leagueId);
    const labeledRoster = overlayExistingByotTeamRoster(
      priority,
      memberIdsFromExistingByotTeam(context.byotEntry?.[priority.leagueId]),
      context.registrant.memberId,
    );
    const returnEligibleMemberIds = new Set(context.returnEligibleMemberIdsByLeagueId?.[priority.leagueId] ?? []);
    // The registrant themselves always counts when they hold the return right —
    // the map may omit them if they only have a sabbatical right loaded later.
    if (hasReturnRight(context, priority) && context.registrant.memberId != null) {
      returnEligibleMemberIds.add(context.registrant.memberId);
    }
    const onExistingPlayInTeam = league?.isPlayInBased === true && context.playInEntry?.[priority.leagueId]?.onExistingTeam === true;
    return {
      leagueId: priority.leagueId,
      priorityRank: priority.priorityRank,
      hasReturnRight: hasReturnRight(context, priority),
      rosterComplete: league ? priorityRosterIsComplete(league, labeledRoster, context.registrant.memberId) : false,
      rosterMeetsPlayInMinimum: league
        ? onExistingPlayInTeam || priorityRosterMeetsPlayInMinimum(league, labeledRoster, context.registrant.memberId)
        : false,
      rosterAllReturning: league
        ? priorityRosterAllReturning(league, labeledRoster, returnEligibleMemberIds, context.registrant.memberId)
        : false,
      feeMinor: league?.registrationFeeMinor ?? 0,
      allowsWaitlist: league?.allowsWaitlist === true,
      isPlayInBased: league?.isPlayInBased === true,
      hasVacancies: leagueHasVacancies(league),
      hasTemporaryFillVacancy: leagueHasTemporaryFillVacancy(league),
      playInGuaranteed: false,
      isInstructional: league?.format === 'instructional',
      exemptFromReturnQuota: league?.exemptFromReturnQuota === true,
    };
  });

  return labelPriorityEntries({
    candidates,
    desiredLeagueCount: context.desiredLeagueCount,
    mode: context.registrationState === 'open' ? 'open' : 'priority',
    isLifetimeMember: context.registrant.hasLifetimeMembership === true,
  });
}

export function guaranteedPriorityLeagueIds(evaluation: LeaguePriorityEvaluation): number[] {
  return evaluation.entries.filter((entry) => entry.guaranteed).map((entry) => entry.leagueId);
}

export function waitlistedPriorityEntries(evaluation: LeaguePriorityEvaluation): LeaguePriorityEntryEvaluation[] {
  return evaluation.entries.filter((entry) => entry.label === 'waitlisted');
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export type PriorityValidationResult = BusinessDecision<'valid' | 'invalid'> & {
  deferralReasonCodes: RegistrationReasonCode[];
  evaluation: LeaguePriorityEvaluation;
};

function validateDesiredCount(context: RegistrationContext, blockingErrors: DecisionMessage[]): void {
  if (context.membershipOption === 'junior_recreational') return;
  const raw = context.desiredLeagueCount;
  if (context.priorities.length === 0 && (raw == null || raw === 0)) return;
  if (raw == null) {
    blockingErrors.push(
      blockingError('desired_league_count_required', 'Choose how many leagues you want to play in.'),
    );
    return;
  }
  if (!Number.isInteger(raw) || raw < 1 || raw > MAX_DESIRED_LEAGUE_COUNT) {
    blockingErrors.push(
      blockingError(
        'desired_league_count_out_of_range',
        `Choose between 1 and ${MAX_DESIRED_LEAGUE_COUNT} leagues.`,
      ),
    );
    return;
  }
  if (context.priorities.length < raw) {
    blockingErrors.push(
      blockingError(
        'priority_list_too_short',
        `List at least ${raw} ${raw === 1 ? 'league' : 'leagues'} so we know which ones you want.`,
      ),
    );
  }
}

function validateRanks(context: RegistrationContext, blockingErrors: DecisionMessage[]): void {
  const leagueIds = context.priorities.map((priority) => priority.leagueId);
  if (new Set(leagueIds).size !== leagueIds.length) {
    blockingErrors.push(
      blockingError('priority_list_duplicate_league', 'Each league may appear only once on your list.'),
    );
  }
  const ranks = context.priorities.map((priority) => priority.priorityRank).sort((a, b) => a - b);
  const contiguous = ranks.every((rank, index) => rank === index + 1);
  if (!contiguous) {
    blockingErrors.push(
      blockingError('priority_rank_not_contiguous', 'League priorities must be numbered consecutively from 1.'),
    );
  }
  if (!isPriorityOrderClamped(context.priorities, context.leagues)) {
    blockingErrors.push(
      blockingError(
        'play_in_must_outrank_other_leagues',
        'Play-in leagues must be ranked above your other leagues.',
      ),
    );
  }
}

function playInDraftJoinsCommittedIncompleteTeam(
  context: RegistrationContext,
  priority: LeaguePriorityInput,
  entry: Pick<PlayInEntryContext, 'teamSize' | 'committedOtherMemberIds' | 'committedOtherMemberTeams'>,
  expectedSize: number,
): boolean {
  const teamSize = entry.teamSize ?? expectedSize;
  const teams = entry.committedOtherMemberTeams ?? [];
  const committed = new Set(entry.committedOtherMemberIds);
  const conflicting = (priority.teamRosterPlacements ?? []).filter((placement) =>
    committed.has(placement.memberId),
  );
  const teamsById = new Map<number, (typeof teams)[number]['team']>();
  for (const placement of conflicting) {
    const match = teams.find((item) => item.memberId === placement.memberId);
    if (!match) return false;
    teamsById.set(match.team.id, match.team);
  }
  if (teamsById.size !== 1) return false;
  const team = [...teamsById.values()][0];
  if (!team) return false;
  const draftMemberIds = new Set((priority.teamRosterPlacements ?? []).map((placement) => placement.memberId));
  if (context.registrant.memberId != null) draftMemberIds.add(context.registrant.memberId);
  return playInDraftJoinsIncompleteTeam({
    teamSize,
    teamMemberCount: team.members.length,
    teamMemberIds: team.members.map((member) => member.memberId),
    draftMemberIds,
  });
}

function validateRoster(
  context: RegistrationContext,
  league: LeagueConfig,
  priority: LeaguePriorityInput,
  blockingErrors: DecisionMessage[],
): void {
  const expectedSize = expectedByotRosterSize(league);

  if (league.isPlayInBased) {
    if (expectedSize == null) {
      blockingErrors.push(
        blockingError(
          'byot_play_in_requires_full_roster',
          `Include at least one person on your ${league.name} roster.`,
        ),
      );
      return;
    }
    const entry = context.playInEntry?.[league.id];
    const counts = countPriorityRoster(priority, context.registrant.memberId);
    const minSize = Math.min(MIN_PLAY_IN_ROSTER_SIZE, expectedSize);
    if (!entry?.onExistingTeam && counts.total < minSize) {
      blockingErrors.push(
        blockingError(
          'byot_play_in_requires_minimum_roster',
          counts.total === 0
            ? `Include at least one person on your ${league.name} roster.`
            : `${league.name} needs at least ${minSize} players on the team to enter.`,
        ),
      );
    } else if (counts.total > expectedSize) {
      blockingErrors.push(
        blockingError(
          'byot_play_in_requires_full_roster',
          `${league.name} allows at most ${expectedSize} players.`,
        ),
      );
    }
    if (entry) {
      const committed = new Set(entry.committedOtherMemberIds);
      const conflicting = (priority.teamRosterPlacements ?? []).filter((placement) =>
        committed.has(placement.memberId),
      );
      if (conflicting.length > 0 && !playInDraftJoinsCommittedIncompleteTeam(context, priority, entry, expectedSize)) {
        blockingErrors.push(
          blockingError(
            'play_in_teammate_already_committed',
            'One or more selected teammates are already on another declared team for this league. Contact membership@trianglecurling.com to sort out team assignments.',
          ),
        );
      }
    }
    return;
  }

  if (league.leagueType !== 'bring_your_own_team') return;

  if (expectedSize == null) {
    blockingErrors.push(
      blockingError('byot_requires_full_roster', 'Bring-your-own-team leagues require a team roster.'),
    );
    return;
  }
  const counts = countPriorityRoster(priority, context.registrant.memberId);
  const byot = context.byotEntry?.[league.id];
  if (!byot?.onExistingTeam && counts.total !== expectedSize) {
    blockingErrors.push(
      blockingError(
        'byot_requires_full_roster',
        `Bring-your-own-team leagues require exactly ${expectedSize} players for this league.`,
      ),
    );
  }
  if (byot) {
    const committed = new Set(byot.committedOtherMemberIds);
    const conflicting = (priority.teamRosterPlacements ?? []).filter((placement) =>
      committed.has(placement.memberId),
    );
    if (conflicting.length > 0 && !playInDraftJoinsCommittedIncompleteTeam(context, priority, byot, expectedSize)) {
      blockingErrors.push(
        blockingError(
          'play_in_teammate_already_committed',
          'One or more selected teammates are already on another declared team for this league. Contact membership@trianglecurling.com to sort out team assignments.',
        ),
      );
    }
  }
  const pending = pendingRosterNames(priority.byotTeammateText).map((name) => name.toLowerCase());
  if (new Set(pending).size !== pending.length) {
    blockingErrors.push(blockingError('byot_requires_full_roster', 'Teammate names must be unique.'));
  }
}

function validatePriority(
  context: RegistrationContext,
  priority: LeaguePriorityInput,
  blockingErrors: DecisionMessage[],
): void {
  const league = getLeague(context, priority.leagueId);
  if (!league) {
    blockingErrors.push(
      blockingError(
        'league_not_in_registration_session',
        'Selected league is not available for this registration session.',
      ),
    );
    return;
  }
  if (league.isJuniorRecreational === true) {
    blockingErrors.push(
      blockingError(
        'junior_recreational_exclusive',
        'Junior Recreational is a membership choice. It cannot be added to the priority list.',
      ),
    );
    return;
  }
  if (league.sessionId != null && league.sessionId !== context.session.id) {
    blockingErrors.push(
      blockingError(
        'league_not_in_registration_session',
        'Selected league is not available for this registration session.',
      ),
    );
    return;
  }

  blockingErrors.push(...validateLeagueEligibility(context, league).blockingErrors);

  const hasOwnSabbaticalSelection = context.selections.some(
    (selection) => selection.selectionType === 'sabbatical' && selection.leagueId === league.id,
  );
  const alreadyRegisteredTeamSabbatical = findAlreadyRegisteredTeamSabbatical(context, league);

  if (hasOwnSabbaticalSelection && !isDoublesTeamSabbaticalLeague(league)) {
    blockingErrors.push(
      blockingError(
        'sabbatical_league_on_priority_list',
        'A league you are taking sabbatical from cannot also be on your priority list.',
      ),
    );
  } else if (
    isDoublesTeamSabbaticalLeague(league) &&
    (hasOwnSabbaticalSelection || alreadyRegisteredTeamSabbatical !== undefined)
  ) {
    const registrantId = context.registrant.memberId ?? null;
    const sabbaticalRecord = alreadyRegisteredTeamSabbatical ?? findRelevantSabbatical(context, league);
    const partnerFromSabbatical =
      sabbaticalRecord != null
        ? registrantId != null && sabbaticalRecord.memberId === registrantId
          ? sabbaticalRecord.partnerMemberId ?? null
          : sabbaticalRecord.memberId ?? sabbaticalRecord.partnerMemberId ?? null
        : null;
    const priorPartner = context.priorDoublesPartnerByLeagueId?.[league.id];
    const sabbaticalPartnerId = partnerFromSabbatical ?? priorPartner?.memberId ?? null;
    const sabbaticalPartnerName = sabbaticalRecord?.partnerName ?? priorPartner?.name ?? 'your sabbatical partner';

    if (sabbaticalPartnerId != null) {
      const labeledRoster = overlayExistingByotTeamRoster(
        priority,
        memberIdsFromExistingByotTeam(context.byotEntry?.[league.id]),
        registrantId,
      );
      const listedPartnerIds = new Set(
        (labeledRoster.teamRosterPlacements ?? []).map((placement) => placement.memberId),
      );
      if (listedPartnerIds.has(sabbaticalPartnerId)) {
        blockingErrors.push(
          blockingError(
            'sabbatical_league_on_priority_list',
            alreadyRegisteredTeamSabbatical
              ? `Your doubles team with ${sabbaticalPartnerName} already has a sabbatical registered for ${league.name}. Choose a different partner to register a new team.`
              : `Your doubles team with ${sabbaticalPartnerName} is on sabbatical for ${league.name}. Choose a different partner to register a new team, or remove the sabbatical to return together.`,
          ),
        );
      }
    }
  } else if (isDoublesTeamSabbaticalLeague(league)) {
    const continuingReturn = findContinuingDoublesSabbaticalForReturn(context, league);
    if (continuingReturn) {
      const registrantId = context.registrant.memberId ?? null;
      const labeledRoster = overlayExistingByotTeamRoster(
        priority,
        memberIdsFromExistingByotTeam(context.byotEntry?.[league.id]),
        registrantId,
      );
      const otherMemberIds = (labeledRoster.teamRosterPlacements ?? [])
        .map((placement) => placement.memberId)
        .filter((memberId) => registrantId == null || memberId !== registrantId);
      const pending = pendingRosterNames(labeledRoster.byotTeammateText);
      const matchesSabbaticalRoster =
        pending.length === 0 &&
        otherMemberIds.length === 1 &&
        otherMemberIds[0] === continuingReturn.partnerMemberId;
      if (!matchesSabbaticalRoster) {
        const partnerLabel = continuingReturn.partnerName ?? 'your sabbatical partner';
        blockingErrors.push(
          blockingError(
            'byot_requires_full_roster',
            `Returning from your doubles sabbatical for ${league.name} requires the same team roster (with ${partnerLabel}). To register with a different partner, extend or drop the sabbatical first.`,
          ),
        );
      }
    }
  }

  validateRoster(context, league, priority, blockingErrors);
}

function validateSelection(
  context: RegistrationContext,
  selection: RegistrationSelectionInput,
  blockingErrors: DecisionMessage[],
  warnings: DecisionMessage[],
): void {
  if (selection.selectionType === 'junior_recreational') {
    const conflicts =
      context.priorities.length > 0 ||
      context.selections.some((other) => other.selectionType === 'spare_only');
    if (conflicts) {
      blockingErrors.push(
        blockingError(
          'junior_recreational_exclusive',
          'Junior Recreational cannot be combined with other leagues or spare-only.',
        ),
      );
    }
    return;
  }

  if (selection.selectionType === 'spare_only') {
    blockingErrors.push(...validateSpareOnlyEligibility(context).blockingErrors);
    return;
  }

  const league = getLeague(context, selection.leagueId);
  if (!league) {
    blockingErrors.push(
      blockingError(
        'league_not_in_registration_session',
        'Selected league is not available for this registration session.',
      ),
    );
    return;
  }

  if (selection.selectionType === 'sabbatical') {
    const alreadyRegistered = findAlreadyRegisteredTeamSabbatical(context, league);
    if (alreadyRegistered) {
      const registeredBy = alreadyRegistered.registeredByName ?? alreadyRegistered.partnerName;
      blockingErrors.push(
        blockingError(
          'team_sabbatical_already_registered',
          registeredBy
            ? `${registeredBy} has already registered your doubles team sabbatical for ${league.name}. You do not need to register or pay for it again.`
            : `Your doubles team sabbatical for ${league.name} has already been registered for this session.`,
        ),
      );
      return;
    }
    const eligibility = evaluateSabbaticalEligibility(context, league, {
      isTemporarySabbaticalFill: selection.isTemporarySabbaticalFill,
    });
    blockingErrors.push(...eligibility.blockingErrors);
    warnings.push(...eligibility.warnings);
  }
}

/**
 * Every prior-session league must be accounted for: either it is on the priority
 * list, or the registrant chose sabbatical or drop for it.
 *
 * Junior Recreational skips this: it is a membership choice, not a priority-list
 * league, and that path never asks keep-or-leave questions.
 */
function validatePriorLeagueDecisions(context: RegistrationContext, blockingErrors: DecisionMessage[]): void {
  if (context.registrationState !== 'priority') return;
  if (context.membershipOption === 'junior_recreational') return;
  const decided = new Set<number>();
  for (const priority of context.priorities) {
    const league = getLeague(context, priority.leagueId);
    if (league?.predecessorLeagueId != null) decided.add(league.predecessorLeagueId);
  }
  for (const selection of context.selections) {
    if (selection.selectionType !== 'sabbatical' && selection.selectionType !== 'drop') continue;
    const league = getLeague(context, selection.leagueId);
    if (league?.predecessorLeagueId != null) decided.add(league.predecessorLeagueId);
    if (selection.leagueId != null) decided.add(selection.leagueId);
  }

  const returnableLeagueIds = new Set(
    Object.values(context.leagues)
      .filter(
        (league) =>
          isPriorityKeepOrLeaveLeague(league, context.participatedLeagueIds) &&
          findAlreadyRegisteredTeamSabbatical(context, league) === undefined,
      )
      .map((league) => league.predecessorLeagueId as number),
  );

  for (const predecessorId of returnableLeagueIds) {
    if (!decided.has(predecessorId)) {
      blockingErrors.push(
        blockingError(
          'prior_league_decision_required',
          'Choose what to do with each league you played last session.',
        ),
      );
      return;
    }
  }
}

function validateExistingPlayInTeams(context: RegistrationContext, blockingErrors: DecisionMessage[]): void {
  if (context.membershipOption === 'junior_recreational') return;
  for (const league of Object.values(context.leagues)) {
    if (!league.isPlayInBased) continue;
    const entry = context.playInEntry?.[league.id];
    if (!entry?.onExistingTeam) continue;
    const priority = context.priorities.find((item) => item.leagueId === league.id);
    if (!priority) {
      blockingErrors.push(
        blockingError(
          'play_in_existing_team_required',
          `You have already been added to a ${league.name} team, so you must register for ${league.name} with that team. If this is a mistake, contact membership@trianglecurling.com ASAP.`,
        ),
      );
      continue;
    }
    const requiredMembers = (entry.existingTeamMemberIds ?? []).filter(
      (memberId) => context.registrant.memberId == null || memberId !== context.registrant.memberId,
    );
    if (requiredMembers.length > 0 && priorityHasDeclaredRoster(priority)) {
      const listed = new Set((priority.teamRosterPlacements ?? []).map((placement) => placement.memberId));
      if (requiredMembers.some((memberId) => !listed.has(memberId))) {
        blockingErrors.push(
          blockingError(
            'play_in_existing_team_required',
            `You have already been added to a ${league.name} team, so you must register for ${league.name} with that team. If this is a mistake, contact membership@trianglecurling.com ASAP.`,
          ),
        );
      }
    }
  }
}

export function validateLeaguePriorities(context: RegistrationContext): PriorityValidationResult {
  const blockingErrors: DecisionMessage[] = [];
  const warnings: DecisionMessage[] = [];
  const deferralReasonCodes: RegistrationReasonCode[] = [];

  blockingErrors.push(...validateRegistrationIsOpen(context).blockingErrors);

  validateDesiredCount(context, blockingErrors);
  validateRanks(context, blockingErrors);
  validateExistingPlayInTeams(context, blockingErrors);

  for (const priority of context.priorities) {
    validatePriority(context, priority, blockingErrors);
  }
  for (const selection of context.selections) {
    validateSelection(context, selection, blockingErrors, warnings);
  }

  if (sabbaticalClaimCount(context) > MAX_SIMULTANEOUS_SABBATICALS) {
    blockingErrors.push(
      blockingError(
        'sabbatical_limit_exceeded',
        'A registrant may be on sabbatical for at most two leagues.',
      ),
    );
  }

  if (
    (context.membershipOption === 'none' || context.membershipOption === 'social') &&
    context.priorities.length > 0
  ) {
    blockingErrors.push(
      blockingError(
        'sabbatical_only_no_priority_list',
        'This membership cannot include a league priority list.',
      ),
    );
  }

  const evaluation = evaluateLeaguePriorities(context);

  if (!context.registrant.hasLifetimeMembership && evaluation.quotaGuaranteedCount > MAX_PROTECTED_CLAIMS) {
    blockingErrors.push(
      blockingError(
        'protected_claim_limit_exceeded',
        'A registrant may hold at most two guaranteed league spots.',
      ),
    );
  }

  if (evaluation.entries.some((entry) => entry.label === 'superfluous')) {
    blockingErrors.push(
      blockingError(
        'priority_list_has_superfluous_leagues',
        context.registrationState === 'open'
          ? 'Remove leagues below the ones that already fill the number you asked for, or move one higher.'
          : 'Remove leagues below the ones that already fill the number you asked for, or move one higher if you want it as a switch with guaranteed fallback.',
      ),
    );
  }

  validatePriorLeagueDecisions(context, blockingErrors);
  blockingErrors.push(...validateContinuingSabbaticalDecisions(context));

  deferralReasonCodes.push(...leaguePlacementDeferralReasons(evaluation));

  const decision = createDecision({
    status: blockingErrors.length > 0 ? 'invalid' : 'valid',
    allowed: blockingErrors.length === 0,
    blockingErrors,
    warnings,
    reasonCodes: deferralReasonCodes,
    requiresStaffReview: warnings.some((item) => item.code === 'sabbatical_staff_override_required'),
  });

  return {
    ...decision,
    deferralReasonCodes: Array.from(new Set(deferralReasonCodes)),
    evaluation,
  };
}

/**
 * Waitlists, incomplete rosters, play-in entries, and subject-to-availability
 * leftovers. Any registration that includes a play-in league always defers
 * payment until placement settles.
 */
export function leaguePlacementDeferralReasons(evaluation: LeaguePriorityEvaluation): RegistrationReasonCode[] {
  const reasons: RegistrationReasonCode[] = [];
  const hasPlayInEntry = evaluation.entries.some(
    (entry) => entry.isPlayInBased && entry.label !== 'superfluous',
  );
  if (hasPlayInEntry) {
    reasons.push('play_in_placement_pending');
  }

  const billed = immediateChargeEntries(evaluation);
  if (billed.length >= evaluation.desiredLeagueCount) return reasons;

  const billedLeagueIds = new Set(billed.map((entry) => entry.leagueId));
  for (const entry of evaluation.entries) {
    if (entry.priorityRank > evaluation.desiredLeagueCount) continue;
    if (billedLeagueIds.has(entry.leagueId)) continue;
    if (entry.label === 'superfluous') continue;
    if (entry.isPlayInBased) {
      reasons.push('play_in_placement_pending');
    } else if (entry.label === 'waitlisted') {
      reasons.push('waitlist_placement_pending');
    } else {
      reasons.push('non_guaranteed_league_defers_payment');
    }
  }
  if (reasons.length === 0) reasons.push('non_guaranteed_league_defers_payment');
  return reasons;
}

/**
 * The basic ice fallback question is asked when the list has no guaranteed
 * leagues, so the registrant might end the session with no protected ice.
 * Available and subject-to-availability entries do not hide the question.
 * New curlers are not asked unless they report at least one year of experience.
 */
export function shouldCollectBasicIceFallback(context: RegistrationContext): boolean {
  if (context.membershipOption === 'regular_spare_only') return false;
  if (context.membershipOption === 'junior_recreational') return false;
  if (!experienceAllowsBasicIcePrivileges(context.experience.type, context.experience.selfReportedYears)) {
    return false;
  }
  const evaluation = evaluateLeaguePriorities(context);
  return evaluation.guaranteedCount === 0;
}
