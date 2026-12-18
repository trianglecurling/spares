import { canExtendSabbaticalIntoLeague } from './sabbaticalDurationLimit.js';
import { blockingError, type DecisionMessage } from './registrationDecisionTypes.js';
import type { ExistingSabbatical, LeagueConfig, RegistrationContext } from './registrationContext.js';
import { findRelevantSabbatical } from './registrationReturningRights.js';

export type ContinuingSabbaticalSummary = {
  sabbaticalId: number;
  leagueId: number;
  leagueName: string;
  priorLeagueId: number;
  firstSabbaticalStartDate: string;
  canExtend: boolean;
  extensionBlockedMessage: string | null;
  sabbaticalFeeMinor: number;
  partnerMemberId?: number | null;
  partnerName?: string | null;
};

export type TeamSabbaticalAlreadyRegisteredSummary = {
  sabbaticalId: number;
  leagueId: number;
  leagueName: string;
  partnerMemberId: number | null;
  partnerName: string | null;
  registeredByMemberId: number | null;
  registeredByName: string | null;
};

export function isDoublesTeamSabbaticalLeague(
  league: Pick<LeagueConfig, 'leagueType' | 'format' | 'allowsSabbatical'> | null | undefined,
): boolean {
  return (
    league != null &&
    league.leagueType === 'bring_your_own_team' &&
    league.format === 'doubles' &&
    league.allowsSabbatical === true
  );
}

/**
 * Returns an active doubles team sabbatical for `league` in the current session
 * that was already registered by the teammate (or staff), i.e. not owned as an
 * editable sabbatical selection on the registrant's own current registration.
 */
export function findAlreadyRegisteredTeamSabbatical(
  context: RegistrationContext,
  league: Pick<LeagueConfig, 'id' | 'leagueType' | 'format' | 'allowsSabbatical'>,
): ExistingSabbatical | undefined {
  if (!isDoublesTeamSabbaticalLeague(league)) return undefined;
  return context.existingSabbaticals.find((sabbatical) => {
    if (sabbatical.currentLeagueId !== league.id) return false;
    if (sabbatical.status !== 'active' && sabbatical.status !== 'staff_overridden') return false;
    if (
      context.currentRegistrationId != null &&
      sabbatical.sourceRegistrationId != null &&
      sabbatical.sourceRegistrationId === context.currentRegistrationId
    ) {
      return false;
    }
    if (
      context.currentRegistrationId == null &&
      sabbatical.memberId != null &&
      context.registrant.memberId != null &&
      sabbatical.memberId === context.registrant.memberId &&
      context.selections.some(
        (selection) => selection.selectionType === 'sabbatical' && selection.leagueId === league.id,
      )
    ) {
      return false;
    }
    return true;
  });
}

export type ContinuingDoublesSabbaticalReturn = {
  sabbatical: ExistingSabbatical;
  partnerMemberId: number;
  partnerName: string | null;
};

/**
 * Returns the continuing doubles sabbatical partner when the registrant holds
 * a prior-session doubles sabbatical for `league` (and no current-session team
 * sabbatical has already been registered by a partner).
 */
export function findContinuingDoublesSabbaticalForReturn(
  context: RegistrationContext,
  league: LeagueConfig,
): ContinuingDoublesSabbaticalReturn | null {
  if (!isDoublesTeamSabbaticalLeague(league)) return null;
  if (findAlreadyRegisteredTeamSabbatical(context, league)) return null;
  const playedPredecessor =
    league.predecessorLeagueId != null && context.participatedLeagueIds.includes(league.predecessorLeagueId);
  if (playedPredecessor) return null;
  const sabbatical = findRelevantSabbatical(context, league);
  if (!sabbatical || sabbatical.currentLeagueId === league.id) return null;
  const registrantId = context.registrant.memberId ?? null;
  const partnerMemberId =
    registrantId != null && sabbatical.memberId === registrantId
      ? sabbatical.partnerMemberId ?? null
      : sabbatical.memberId ?? sabbatical.partnerMemberId ?? null;
  if (partnerMemberId == null) return null;
  return {
    sabbatical,
    partnerMemberId,
    partnerName: sabbatical.partnerName ?? null,
  };
}

export function listTeamSabbaticalsAlreadyRegistered(
  context: RegistrationContext,
): TeamSabbaticalAlreadyRegisteredSummary[] {
  const summaries: TeamSabbaticalAlreadyRegisteredSummary[] = [];
  for (const league of Object.values(context.leagues)) {
    const sabbatical = findAlreadyRegisteredTeamSabbatical(context, league);
    if (!sabbatical) continue;
    const registrantId = context.registrant.memberId ?? null;
    const otherPartnerId =
      registrantId != null && sabbatical.memberId === registrantId
        ? sabbatical.partnerMemberId ?? null
        : sabbatical.memberId ?? sabbatical.partnerMemberId ?? null;
    summaries.push({
      sabbaticalId: sabbatical.id,
      leagueId: league.id,
      leagueName: league.name,
      partnerMemberId: otherPartnerId,
      partnerName: sabbatical.partnerName ?? null,
      registeredByMemberId: sabbatical.memberId ?? null,
      registeredByName: sabbatical.registeredByName ?? sabbatical.partnerName ?? null,
    });
  }
  return summaries.sort((a, b) => a.leagueName.localeCompare(b.leagueName));
}

export function isActiveSabbaticalRecord(sabbatical: ExistingSabbatical): boolean {
  return sabbatical.status === 'active' || sabbatical.status === 'staff_overridden' || sabbatical.status === 'returning';
}

/**
 * Last-session leagues that belong on the priority list or need sabbatical/drop.
 * Junior Recreational is a membership choice, not a priority-list league.
 */
export function isPriorityKeepOrLeaveLeague(
  league: Pick<LeagueConfig, 'predecessorLeagueId' | 'isJuniorRecreational'>,
  participatedLeagueIds: readonly number[],
): boolean {
  if (league.isJuniorRecreational === true) return false;
  return league.predecessorLeagueId != null && participatedLeagueIds.includes(league.predecessorLeagueId);
}

export function leagueRequiresPriorSessionDecision(
  context: RegistrationContext,
  league: LeagueConfig,
): boolean {
  if (context.registrationState !== 'priority') return false;
  if (findAlreadyRegisteredTeamSabbatical(context, league)) return false;
  const playedPredecessor =
    league.predecessorLeagueId != null && context.participatedLeagueIds.includes(league.predecessorLeagueId);
  const continuingSabbatical = findRelevantSabbatical(context, league) !== undefined;
  return playedPredecessor || continuingSabbatical;
}

export function listLeaguesRequiringPriorSessionDecision(context: RegistrationContext): LeagueConfig[] {
  return Object.values(context.leagues).filter((league) => leagueRequiresPriorSessionDecision(context, league));
}

export function listContinuingSabbaticalSummaries(context: RegistrationContext): ContinuingSabbaticalSummary[] {
  if (context.registrationState !== 'priority') return [];

  const summaries: ContinuingSabbaticalSummary[] = [];
  for (const league of Object.values(context.leagues)) {
    if (findAlreadyRegisteredTeamSabbatical(context, league)) continue;
    const sabbatical = findRelevantSabbatical(context, league);
    if (!sabbatical) continue;

    const playedPredecessor =
      league.predecessorLeagueId != null && context.participatedLeagueIds.includes(league.predecessorLeagueId);
    if (playedPredecessor) continue;

    const durationCheck = canExtendSabbaticalIntoLeague({
      sabbatical,
      league,
      durationLimitYears: context.sabbaticalDurationLimitYears,
      staffOverrideSabbaticalDuration: context.staffOverrideSabbaticalDuration,
    });

    const registrantId = context.registrant.memberId ?? null;
    const otherPartnerId =
      registrantId != null && sabbatical.memberId === registrantId
        ? sabbatical.partnerMemberId ?? null
        : sabbatical.memberId ?? sabbatical.partnerMemberId ?? null;

    summaries.push({
      sabbaticalId: sabbatical.id,
      leagueId: league.id,
      leagueName: league.name,
      priorLeagueId: sabbatical.currentLeagueId,
      firstSabbaticalStartDate: sabbatical.firstSabbaticalStartDate,
      canExtend: durationCheck.allowed,
      extensionBlockedMessage: durationCheck.allowed
        ? null
        : durationCheck.blockedMessage ?? 'The configured sabbatical duration limit has been reached for this league.',
      sabbaticalFeeMinor: context.priceConfig.sabbaticalFeeMinor,
      partnerMemberId: otherPartnerId,
      partnerName: sabbatical.partnerName ?? null,
    });
  }

  return summaries.sort((a, b) => a.leagueName.localeCompare(b.leagueName));
}

function hasGuaranteedReturnToSabbaticalLeague(context: RegistrationContext): boolean {
  if (context.registrationState !== 'priority' || !context.registrant.isReturningMember) return false;

  return Object.values(context.leagues).some(
    (league) =>
      league.allowsSabbatical &&
      !findAlreadyRegisteredTeamSabbatical(context, league) &&
      league.predecessorLeagueId != null &&
      context.participatedLeagueIds.includes(league.predecessorLeagueId),
  );
}

/**
 * True when the curler has a continuing sabbatical to extend or drop, or a
 * protected spot in a sabbatical-eligible league. Used to offer sabbatical-only
 * membership and to send social membership through the sabbatical step.
 */
export function canChooseNoMembership(context: RegistrationContext): boolean {
  return listContinuingSabbaticalSummaries(context).length > 0 || hasGuaranteedReturnToSabbaticalLeague(context);
}

export function validateContinuingSabbaticalDecisions(context: RegistrationContext): DecisionMessage[] {
  if (context.membershipOption === 'junior_recreational') return [];

  const blockingErrors: DecisionMessage[] = [];
  for (const summary of listContinuingSabbaticalSummaries(context)) {
    // Returning is expressed by putting the league on the priority list; stepping
    // away is expressed by a sabbatical or drop selection. Either resolves it.
    const onPriorityList = context.priorities.some((priority) => priority.leagueId === summary.leagueId);
    const decision = context.selections.find(
      (selection) =>
        selection.leagueId === summary.leagueId &&
        (selection.selectionType === 'sabbatical' || selection.selectionType === 'drop'),
    );
    if (!onPriorityList && !decision) {
      blockingErrors.push(
        blockingError(
          'continuing_sabbatical_decision_required',
          `Choose whether to return, extend sabbatical, or drop ${summary.leagueName} before continuing.`,
        ),
      );
      continue;
    }

    if (decision?.selectionType === 'sabbatical' && !summary.canExtend) {
      blockingErrors.push(
        blockingError(
          'sabbatical_duration_limit_exceeded',
          summary.extensionBlockedMessage ?? 'Sabbatical duration limit has been reached.',
        ),
      );
    }
  }
  return blockingErrors;
}

export function sabbaticalMatchesLeagueLineage(
  sabbatical: Pick<ExistingSabbatical, 'currentLeagueId' | 'originalLeagueId'>,
  league: Pick<LeagueConfig, 'id' | 'predecessorLeagueId'>,
): boolean {
  return (
    sabbatical.currentLeagueId === league.predecessorLeagueId ||
    sabbatical.originalLeagueId === league.predecessorLeagueId ||
    sabbatical.currentLeagueId === league.id ||
    sabbatical.originalLeagueId === league.id
  );
}
