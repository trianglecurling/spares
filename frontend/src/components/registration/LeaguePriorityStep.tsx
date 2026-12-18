import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { HiChevronDown, HiChevronUp } from 'react-icons/hi2';
import Button from '../Button';
import ChoiceInput from '../ChoiceInput';
import ConfirmDialog from '../ConfirmDialog';
import FormCheckbox from '../FormCheckbox';
import FormField from '../FormField';
import FormFieldMessage from '../FormFieldMessage';
import InlineStateMessage from '../InlineStateMessage';
import PublicStateCard from '../PublicStateCard';
import SortableList from '../dragDrop/SortableList';
import { GuaranteeChip } from './GuaranteeChip';
import PriorityRosterField from './PriorityRosterField';
import {
  playInEntryTeamIsJoinable,
  RegistrationPlayInExistingTeamNotice,
} from './RegistrationPlayInEntryPanel';
import { useAlert } from '../../contexts/AlertContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useMemberOptions } from '../../contexts/MemberOptionsContext';
import {
  addPriority,
  availableLeaguesToAdd,
  canMovePriority,
  countPriorityRoster,
  evaluatePriorityList,
  defaultDesiredLeagueCount,
  expectedByotRosterSize,
  filterPrioritiesToAllowedLeagues,
  leagueCatalogAvailabilityLabel,
  hydratePriorityList,
  seedableWaitlistLeagueIds,
  seedableExistingPlayInTeamLeagueIds,
  addedExistingPlayInTeamCount,
  bumpDesiredLeagueCount,
  applyExistingPlayInTeamRosterIfEmpty,
  isFreeLeague,
  mergeNewlyJoinedWaitlistLeagues,
  mergeNewlyDiscoveredPlayInTeamLeagues,
  omitLeaveBehindDecisionsForListedLeagues,
  MAX_DESIRED_LEAGUE_COUNT,
  MIN_PLAY_IN_ROSTER_SIZE,
  byotGuaranteedReturnFootnoteId,
  byotGuaranteedReturnFootnotes,
  isByotGuaranteedReturnCaveat,
  canReorderPriorityDrop,
  movePriorityInList,
  omittedWaitlistLeagues,
  formatConjunctionList,
  paidPriorLeaguesOffList,
  removePriority,
  reorderPriorities,
  sabbaticalEligiblePriorLeagues,
  defaultSabbaticalOnlyDecisions,
  isDoublesTeamSabbaticalLeague,
  isSabbaticalEligibleLeague,
  leagueById as indexLeaguesById,
  sabbaticalListEntries,
  undecidedContinuingSabbaticalIds,
  undecidedPriorLeagueIds,
  updatePriorityRoster,
  priorityMoveButtonTitle,
  addPriorityAtTop,
  tuesdayBackupWaitlistOptions,
  initialTuesdayBackupWaitlistId,
  isU3League,
  U3_LEAGUE_REGISTRATION_NOTICE,
  MAX_SIMULTANEOUS_SABBATICALS,
  type LeaguePriorityInput,
  type LeaguePrioritySavePayload,
  type PriorLeagueDecision,
  type PriorityLabelMode,
  type RegistrationLeagueCatalogPayload,
} from './leaguePriorityShared';
import {
  experienceSkipsIcePrivilegesStep,
} from '../../utils/registrationResume';
import {
  formatCurrency,
  isLeagueSelectionEligibleLeague,
  leagueScheduleText,
  type LeagueCatalogItem,
  type LeagueEligibilityInput,
  type RegistrationByotDeclaredTeamSummary,
  type RegistrationPlayInEntrySummary,
} from './registrationViewEditShared';
import {
  computeDiscountedEligibleFeeMinor,
  type RegistrationDiscountClaims,
} from '../../utils/registrationMembershipFees';

type Props = {
  payload: RegistrationLeagueCatalogPayload | null;
  eligibility: LeagueEligibilityInput;
  registeringCurler: { id: number | null; name: string };
  saving: boolean;
  continueLabel: string;
  /** Basic ice privileges: only free leagues may be listed or added. */
  restrictToFreeLeagues?: boolean;
  /** Sabbatical-only membership: no priority list; last-session and continuing sabbatical choices only. */
  sabbaticalOnly?: boolean;
  registrationState?: PriorityLabelMode | 'closed';
  discountClaims?: RegistrationDiscountClaims;
  onSave: (input: LeaguePrioritySavePayload) => Promise<void>;
};

type RemovalPrompt = {
  league: LeagueCatalogItem;
  decision: 'sabbatical' | 'drop' | null;
};

function leagueDisplayFeeMinor(
  league: LeagueCatalogItem,
  discountClaims?: RegistrationDiscountClaims,
): number {
  const discounted = discountClaims
    ? computeDiscountedEligibleFeeMinor(
        league.registrationFeeMinor,
        discountClaims,
        league.discountEligible !== false,
      )
    : league.registrationFeeMinor;
  return Math.max(0, discounted);
}

function leagueRowSubtitle(
  league: LeagueCatalogItem,
  discountClaims?: RegistrationDiscountClaims,
): string {
  const schedule = leagueScheduleText(league);
  return [schedule, formatCurrency(leagueDisplayFeeMinor(league, discountClaims))]
    .filter(Boolean)
    .join(' · ');
}

function omittedWaitlistNotice(leagues: LeagueCatalogItem[]) {
  const names = formatConjunctionList(leagues.map((league) => league.name));
  const plural = leagues.length !== 1;
  const pronoun = plural ? 'them' : 'it';
  const leagueNoun = plural ? 'these leagues' : 'this league';
  return (
    <>
      Notice: you are currently on the waitlist for {names}, but you have not included {pronoun} in your priority list
      above. If your spot comes available in this session, it will be <strong>automatically declined</strong>. If you
      are still interested in joining {leagueNoun}, include {pronoun} in your prioritized list above.
    </>
  );
}

/**
 * The single page where a registrant says how many leagues they want and ranks
 * the leagues they want them to be. Guarantee chips are computed locally with
 * the same module the server uses, so they update as the list is reordered
 * without a round trip.
 */
export default function LeaguePriorityStep({
  payload,
  eligibility,
  registeringCurler,
  saving,
  continueLabel,
  restrictToFreeLeagues = false,
  sabbaticalOnly = false,
  registrationState,
  discountClaims,
  onSave,
}: Props) {
  const { showAlert } = useAlert();
  const { confirm } = useConfirm();
  const memberOptions = useMemberOptions({ autoLoad: Boolean(registeringCurler.id) });
  const countInputId = useId();
  const addLeagueInputId = useId();
  const backupWaitlistInputId = useId();
  const listLabelId = useId();
  const sabbaticalsLabelId = useId();
  const paidReturnLabelId = useId();
  const byotReturnCaveatIdPrefix = useId();
  const restrictHydratedRef = useRef(restrictToFreeLeagues);
  const sabbaticalOnlyHydratedRef = useRef(sabbaticalOnly);

  const [priorities, setPriorities] = useState<LeaguePriorityInput[]>([]);
  const [desiredLeagueCount, setDesiredLeagueCount] = useState<number | null>(null);
  const [priorLeagueDecisions, setPriorLeagueDecisions] = useState<PriorLeagueDecision[]>([]);
  const [basicIceFallbackInterest, setBasicIceFallbackInterest] = useState<boolean>(false);
  const [tuesdayBackupWaitlistId, setTuesdayBackupWaitlistId] = useState<number | null>(null);
  const [backupWaitlistTouched, setBackupWaitlistTouched] = useState<boolean>(false);
  const [removalPrompt, setRemovalPrompt] = useState<RemovalPrompt | null>(null);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [playInEntry, setPlayInEntry] = useState<Record<number, RegistrantPlayInEntrySummaryLike>>({});
  const [byotEntry, setByotEntry] = useState<Record<number, RegistrationByotDeclaredTeamSummary>>({});
  const hydratedRef = useRef(false);
  const knownWaitlistLeagueIdsRef = useRef<Set<number>>(new Set());
  const knownPlayInExistingTeamLeagueIdsRef = useRef<Set<number>>(new Set());

  const leagues = useMemo(() => payload?.leagues ?? [], [payload]);
  const leagueById = useMemo(
    () => new Map(leagues.map((league) => [league.id, league])),
    [leagues],
  );

  useEffect(() => {
    if (!payload) return;
    const turnedOnFreeOnly = restrictToFreeLeagues && !restrictHydratedRef.current;
    restrictHydratedRef.current = restrictToFreeLeagues;
    const turnedOnSabbaticalOnly = sabbaticalOnly && !sabbaticalOnlyHydratedRef.current;
    sabbaticalOnlyHydratedRef.current = sabbaticalOnly;
    const currentWaitlistIds = new Set(seedableWaitlistLeagueIds(payload));
    const currentPlayInExistingTeamIds = new Set(
      seedableExistingPlayInTeamLeagueIds(payload, { freeLeaguesOnly: restrictToFreeLeagues }),
    );
    if (!hydratedRef.current || turnedOnFreeOnly || turnedOnSabbaticalOnly) {
      hydratedRef.current = true;
      if (sabbaticalOnly) {
        setPriorities([]);
        setDesiredLeagueCount(null);
        setPriorLeagueDecisions(
          defaultSabbaticalOnlyDecisions({
            priorSeasonLeagueIds: payload.priorSeasonLeagueIds,
            priorLeagueDecisions: payload.priorLeagueDecisions ?? [],
            continuingSabbaticals: payload.continuingSabbaticals ?? [],
            leagues: payload.leagues,
          }),
        );
      } else {
        const nextPriorities = hydratePriorityList(payload, {
          freeLeaguesOnly: restrictToFreeLeagues,
          registrantMemberId: registeringCurler.id,
        });
        const hydratedDecisions = omitLeaveBehindDecisionsForListedLeagues(
          payload.priorLeagueDecisions ?? [],
          nextPriorities,
          indexLeaguesById(payload.leagues),
        );
        const continuingDoublesPartnerByLeagueId = new Map(
          (payload.continuingSabbaticals ?? [])
            .filter((entry) => entry.partnerMemberId != null)
            .map((entry) => [entry.leagueId, entry.partnerMemberId as number]),
        );
        const syncedPriorities = nextPriorities.map((priority) => {
          const partnerId = continuingDoublesPartnerByLeagueId.get(priority.leagueId);
          if (partnerId == null) return priority;
          const leagueItem = payload.leagues.find((item) => item.id === priority.leagueId);
          if (!isDoublesTeamSabbaticalLeague(leagueItem)) return priority;
          const hasLeaveDecision = hydratedDecisions.some(
            (decision) =>
              decision.leagueId === priority.leagueId &&
              (decision.decision === 'sabbatical' || decision.decision === 'drop'),
          );
          if (hasLeaveDecision) return priority;
          return {
            ...priority,
            teamRosterPlacements: [{ memberId: partnerId }],
            byotTeammateText: null,
          };
        });
        setPriorities(syncedPriorities);
        setDesiredLeagueCount(
          bumpDesiredLeagueCount(
            defaultDesiredLeagueCount(payload, { freeLeaguesOnly: restrictToFreeLeagues }),
            addedExistingPlayInTeamCount(payload, syncedPriorities),
          ),
        );
        setPriorLeagueDecisions(hydratedDecisions);
      }
      setBasicIceFallbackInterest(payload.basicIceFallbackInterest === true);
      setTuesdayBackupWaitlistId(payload.tuesdayBackupWaitlistId ?? payload.currentTopWaitlistId ?? null);
      setBackupWaitlistTouched(payload.tuesdayBackupWaitlistId != null);
      setPlayInEntry(payload.playInEntry ?? {});
      setByotEntry(payload.byotEntry ?? {});
      knownWaitlistLeagueIdsRef.current = currentWaitlistIds;
      knownPlayInExistingTeamLeagueIdsRef.current = currentPlayInExistingTeamIds;
      return;
    }
    // Catalog may refresh after the registrant joins a waitlist elsewhere —
    // pull only newly joined leagues onto the list without putting back ones
    // they already removed. Same for declared teams they were newly added to.
    const previouslyKnownWaitlistLeagueIds = knownWaitlistLeagueIdsRef.current;
    knownWaitlistLeagueIdsRef.current = currentWaitlistIds;
    const previouslyKnownPlayInExistingTeamIds = knownPlayInExistingTeamLeagueIdsRef.current;
    knownPlayInExistingTeamLeagueIdsRef.current = currentPlayInExistingTeamIds;
    if (sabbaticalOnly) {
      setPlayInEntry(payload.playInEntry ?? {});
      setByotEntry(payload.byotEntry ?? {});
      return;
    }
    setPriorities((current) =>
      filterPrioritiesToAllowedLeagues(
        mergeNewlyDiscoveredPlayInTeamLeagues(
          mergeNewlyJoinedWaitlistLeagues(current, payload, previouslyKnownWaitlistLeagueIds, {
            freeLeaguesOnly: restrictToFreeLeagues,
          }),
          payload,
          previouslyKnownPlayInExistingTeamIds,
          { freeLeaguesOnly: restrictToFreeLeagues },
        ),
        payload.leagues,
        restrictToFreeLeagues,
      ),
    );
    setPlayInEntry(payload.playInEntry ?? {});
    setByotEntry(payload.byotEntry ?? {});
  }, [payload, registeringCurler.id, restrictToFreeLeagues, sabbaticalOnly]);

  const memberNameById = useMemo(
    () => new Map(memberOptions.options.map((option) => [option.id, option.name])),
    [memberOptions.options],
  );

  const evaluation = useMemo(
    () =>
      evaluatePriorityList({
        priorities,
        leagues,
        desiredLeagueCount,
        returnRightLeagueIds: payload?.returnRightLeagueIds ?? [],
        returnEligibleMemberIdsByLeagueId: payload?.returnEligibleMemberIdsByLeagueId ?? {},
        playInEntry: playInEntry as Record<number, RegistrationPlayInEntrySummary>,
        byotEntry,
        priorLeagueDecisions,
        teamSabbaticalsAlreadyRegistered: payload?.teamSabbaticalsAlreadyRegistered ?? [],
        registrantMemberId: registeringCurler.id,
        registrationState: registrationState ?? payload?.registrationState,
      }),
    [
      byotEntry,
      desiredLeagueCount,
      leagues,
      payload?.registrationState,
      payload?.returnEligibleMemberIdsByLeagueId,
      payload?.returnRightLeagueIds,
      payload?.teamSabbaticalsAlreadyRegistered,
      playInEntry,
      priorLeagueDecisions,
      priorities,
      registeringCurler.id,
      registrationState,
    ],
  );

  const allowsBasicIceFallback =
    !sabbaticalOnly &&
    !restrictToFreeLeagues &&
    !experienceSkipsIcePrivilegesStep(eligibility.experienceType, eligibility.experienceSelfReportedYears);

  const labelByLeagueId = useMemo(
    () => new Map(evaluation.entries.map((entry) => [entry.leagueId, entry.label])),
    [evaluation.entries],
  );

  const byotReturnFootnotes = useMemo(
    () =>
      byotGuaranteedReturnFootnotes(
        evaluation.entries.map((entry) => ({
          label: entry.label,
          league: leagueById.get(entry.leagueId),
          onExistingTeam: byotEntry[entry.leagueId]?.onExistingTeam === true,
        })),
        byotReturnCaveatIdPrefix,
      ),
    [byotEntry, byotReturnCaveatIdPrefix, evaluation.entries, leagueById],
  );

  const eligibleLeagues = useMemo(
    () =>
      leagues.filter((league) => {
        if (sabbaticalOnly) return false;
        if (!isLeagueSelectionEligibleLeague(league, eligibility)) return false;
        if (restrictToFreeLeagues && !isFreeLeague(league)) return false;
        return true;
      }),
    [eligibility, leagues, restrictToFreeLeagues, sabbaticalOnly],
  );

  const addableLeagues = useMemo(
    () =>
      availableLeaguesToAdd({
        leagues: eligibleLeagues,
        priorities,
        isEligible: () => true,
      }),
    [eligibleLeagues, priorities],
  );

  const teamSabbaticalsAlreadyRegistered = useMemo(
    () => payload?.teamSabbaticalsAlreadyRegistered ?? [],
    [payload?.teamSabbaticalsAlreadyRegistered],
  );
  const sabbaticals = useMemo(
    () =>
      sabbaticalListEntries({
        continuingSabbaticals: payload?.continuingSabbaticals ?? [],
        priorLeagueDecisions,
        priorities,
        leagues,
        defaultSabbaticalFeeMinor: payload?.sabbaticalFeeMinor ?? 0,
        priorDoublesPartnerByLeagueId: payload?.priorDoublesPartnerByLeagueId,
      }),
    [
      leagues,
      payload?.continuingSabbaticals,
      payload?.priorDoublesPartnerByLeagueId,
      payload?.sabbaticalFeeMinor,
      priorLeagueDecisions,
      priorities,
    ],
  );

  const paidReturnLeagues = useMemo(
    () =>
      restrictToFreeLeagues
        ? paidPriorLeaguesOffList({
            priorSeasonLeagueIds: payload?.priorSeasonLeagueIds ?? [],
            priorities,
            priorLeagueDecisions,
            leagues,
          })
        : [],
    [leagues, payload?.priorSeasonLeagueIds, priorLeagueDecisions, priorities, restrictToFreeLeagues],
  );
  const paidReturnLeaguesWithChoice = useMemo(
    () => paidReturnLeagues.filter((league) => league.allowsSabbatical),
    [paidReturnLeagues],
  );
  const sabbaticalOnlyLastSessionLeagues = useMemo(
    () =>
      sabbaticalOnly
        ? sabbaticalEligiblePriorLeagues({
            priorSeasonLeagueIds: payload?.priorSeasonLeagueIds ?? [],
            leagues,
          })
        : [],
    [leagues, payload?.priorSeasonLeagueIds, sabbaticalOnly],
  );
  const lastSessionLeaguesForDecisions = sabbaticalOnly
    ? sabbaticalOnlyLastSessionLeagues
    : paidReturnLeaguesWithChoice;
  const lastSessionLeagueIds = useMemo(
    () => new Set(lastSessionLeaguesForDecisions.map((league) => league.id)),
    [lastSessionLeaguesForDecisions],
  );
  const sabbaticalCount = useMemo(() => {
    const ids = new Set<number>();
    for (const entry of priorLeagueDecisions) {
      if (entry.decision === 'sabbatical') ids.add(entry.leagueId);
    }
    for (const entry of teamSabbaticalsAlreadyRegistered) {
      ids.add(entry.leagueId);
    }
    return ids.size;
  }, [priorLeagueDecisions, teamSabbaticalsAlreadyRegistered]);
  const canTakeAnotherSabbatical = (leagueId: number) => {
    const current = priorLeagueDecisions.find((entry) => entry.leagueId === leagueId)?.decision;
    if (current === 'sabbatical') return true;
    return sabbaticalCount < MAX_SIMULTANEOUS_SABBATICALS;
  };
  const sabbaticalLimitDescription = `You can hold at most ${MAX_SIMULTANEOUS_SABBATICALS} sabbaticals. Drop another one first.`;
  const sabbaticalsToShow = useMemo(
    () => sabbaticals.filter((entry) => entry.kind === 'continuing' || !lastSessionLeagueIds.has(entry.leagueId)),
    [lastSessionLeagueIds, sabbaticals],
  );
  const omittedWaitlists = useMemo(
    () => (payload ? omittedWaitlistLeagues(payload, priorities) : []),
    [payload, priorities],
  );

  const maxSelectableCount = Math.min(
    MAX_DESIRED_LEAGUE_COUNT,
    Math.max(eligibleLeagues.length, 1),
  );

  const updateRoster = (leagueId: number, update: Partial<LeaguePriorityInput>) => {
    setPriorities((current) => updatePriorityRoster(current, leagueId, update));
  };

  const moveLeague = (leagueId: number, direction: 'up' | 'down') => {
    setPriorities((current) => movePriorityInList(current, leagueId, direction, leagues));
    setValidationMessage(null);
  };

  const isPriorSeasonLeague = (leagueId: number) => (payload?.priorSeasonLeagueIds ?? []).includes(leagueId);

  const applyRemoval = (leagueId: number, decision: 'sabbatical' | 'drop' | null) => {
    if (decision === 'sabbatical' && !canTakeAnotherSabbatical(leagueId)) {
      setValidationMessage(sabbaticalLimitDescription);
      setRemovalPrompt(null);
      return;
    }
    setPriorities((current) => removePriority(current, leagueId, leagues));
    setPriorLeagueDecisions((current) => {
      const without = current.filter((entry) => entry.leagueId !== leagueId);
      return decision ? [...without, { leagueId, decision }] : without;
    });
    setRemovalPrompt(null);
    setValidationMessage(null);
  };

  const requestRemoval = async (league: LeagueCatalogItem) => {
    if (league.isPlayInBased && playInEntry[league.id]?.onExistingTeam) {
      return;
    }
    const keepingDoublesSabbatical =
      isDoublesTeamSabbaticalLeague(league) &&
      priorLeagueDecisions.some((entry) => entry.leagueId === league.id && entry.decision === 'sabbatical');
    if (keepingDoublesSabbatical) {
      const confirmed = await confirm({
        title: 'Remove league',
        message: `Remove ${league.name} from your priority list? Your doubles team sabbatical will remain active.`,
        confirmText: 'Remove',
      });
      if (confirmed) {
        setPriorities((current) => removePriority(current, league.id, leagues));
        setValidationMessage(null);
      }
      return;
    }
    if (isPriorSeasonLeague(league.id) && league.allowsSabbatical) {
      setRemovalPrompt({ league, decision: null });
      return;
    }
    if (isPriorSeasonLeague(league.id)) {
      const confirmed = await confirm({
        title: 'Remove league',
        message: `${league.name} does not offer sabbaticals. Removing it gives up your return right.`,
        confirmText: 'Drop',
      });
      if (confirmed) applyRemoval(league.id, 'drop');
      return;
    }
    const confirmed = await confirm({
      title: 'Remove league',
      message: `Remove ${league.name} from your priority list?`,
      confirmText: 'Remove',
    });
    if (confirmed) applyRemoval(league.id, null);
  };

  const addLeague = (leagueId: number) => {
    if (sabbaticalOnly) return;
    const league = leagueById.get(leagueId);
    if (restrictToFreeLeagues && !isFreeLeague(league)) return;
    const keepingDoublesSabbatical =
      isDoublesTeamSabbaticalLeague(league) &&
      (priorLeagueDecisions.some((entry) => entry.leagueId === leagueId && entry.decision === 'sabbatical') ||
        teamSabbaticalsAlreadyRegistered.some((entry) => entry.leagueId === leagueId));
    const continuingEntry = isDoublesTeamSabbaticalLeague(league)
      ? (payload?.continuingSabbaticals ?? []).find((entry) => entry.leagueId === leagueId)
      : undefined;
    const lockedDoublesPartnerId =
      !keepingDoublesSabbatical && continuingEntry?.partnerMemberId != null
        ? continuingEntry.partnerMemberId
        : null;
    setPriorities((current) => {
      const next = addPriority(current, leagueId, leagues);
      if (lockedDoublesPartnerId != null) {
        return updatePriorityRoster(next, leagueId, {
          teamRosterPlacements: [{ memberId: lockedDoublesPartnerId }],
          byotTeammateText: null,
        });
      }
      const summary = playInEntry[leagueId] ?? byotEntry[leagueId];
      if (summary?.onExistingTeam && summary.existingTeam) {
        return applyExistingPlayInTeamRosterIfEmpty(next, leagueId, summary.existingTeam, registeringCurler.id);
      }
      if (!keepingDoublesSabbatical) {
        const priorTeam = summary?.priorSessionTeam;
        if (priorTeam && priorTeam.members.length > 0) {
          return applyExistingPlayInTeamRosterIfEmpty(next, leagueId, priorTeam, registeringCurler.id);
        }
      }
      return next;
    });
    if (!keepingDoublesSabbatical) {
      setPriorLeagueDecisions((current) => current.filter((entry) => entry.leagueId !== leagueId));
    }
    setValidationMessage(null);
    if (!priorities.some((entry) => entry.leagueId === leagueId) && isU3League(league)) {
      showAlert(U3_LEAGUE_REGISTRATION_NOTICE, 'warning', 'U3 League notice');
    }
  };

  const returnFromSabbatical = (leagueId: number) => {
    if (sabbaticalOnly) return;
    const league = leagueById.get(leagueId);
    if (restrictToFreeLeagues && !isFreeLeague(league)) return;
    setPriorLeagueDecisions((current) => current.filter((entry) => entry.leagueId !== leagueId));
    setPriorities((current) => {
      if (current.some((priority) => priority.leagueId === leagueId)) return current;
      const next = addPriority(current, leagueId, leagues);
      const summary = playInEntry[leagueId] ?? byotEntry[leagueId];
      if (summary?.onExistingTeam && summary.existingTeam) {
        return applyExistingPlayInTeamRosterIfEmpty(next, leagueId, summary.existingTeam, registeringCurler.id);
      }
      const priorTeam = summary?.priorSessionTeam;
      if (priorTeam && priorTeam.members.length > 0) {
        return applyExistingPlayInTeamRosterIfEmpty(next, leagueId, priorTeam, registeringCurler.id);
      }
      return next;
    });
    setValidationMessage(null);
  };

  const applyContinuingSabbaticalChoice = (
    leagueId: number,
    choice: 'sabbatical' | 'return' | 'drop',
  ) => {
    if (choice === 'return') {
      if (sabbaticalOnly) return;
      const league = leagueById.get(leagueId);
      if (restrictToFreeLeagues && !isFreeLeague(league)) return;
      const continuingEntry = (payload?.continuingSabbaticals ?? []).find(
        (entry) => entry.leagueId === leagueId,
      );
      const lockedDoublesPartnerId =
        isDoublesTeamSabbaticalLeague(league) && continuingEntry?.partnerMemberId != null
          ? continuingEntry.partnerMemberId
          : null;
      setPriorities((current) => {
        const next = addPriorityAtTop(current, leagueId, leagues);
        if (lockedDoublesPartnerId != null) {
          return updatePriorityRoster(next, leagueId, {
            teamRosterPlacements: [{ memberId: lockedDoublesPartnerId }],
            byotTeammateText: null,
          });
        }
        const summary = playInEntry[leagueId] ?? byotEntry[leagueId];
        if (summary?.onExistingTeam && summary.existingTeam) {
          return applyExistingPlayInTeamRosterIfEmpty(next, leagueId, summary.existingTeam, registeringCurler.id);
        }
        const priorTeam = summary?.priorSessionTeam;
        if (priorTeam && priorTeam.members.length > 0) {
          return applyExistingPlayInTeamRosterIfEmpty(next, leagueId, priorTeam, registeringCurler.id);
        }
        return next;
      });
      setPriorLeagueDecisions((current) => current.filter((entry) => entry.leagueId !== leagueId));
    } else {
      if (choice === 'sabbatical' && !canTakeAnotherSabbatical(leagueId)) {
        setValidationMessage(
          `You can hold at most ${MAX_SIMULTANEOUS_SABBATICALS} sabbaticals. Drop another one first.`,
        );
        return;
      }
      setPriorities((current) => removePriority(current, leagueId, leagues));
      setPriorLeagueDecisions((current) => {
        const without = current.filter((entry) => entry.leagueId !== leagueId);
        return [...without, { leagueId, decision: choice }];
      });
    }
    setValidationMessage(null);
  };

  const setSabbaticalDecision = (leagueId: number, decision: 'sabbatical' | 'drop') => {
    if (decision === 'sabbatical' && !canTakeAnotherSabbatical(leagueId)) {
      setValidationMessage(
        `You can hold at most ${MAX_SIMULTANEOUS_SABBATICALS} sabbaticals. Drop another one first.`,
      );
      return;
    }
    setPriorLeagueDecisions((current) => {
      const without = current.filter((entry) => entry.leagueId !== leagueId);
      return [...without, { leagueId, decision }];
    });
    setValidationMessage(null);
  };

  useEffect(() => {
    const autoDrops = sabbaticalOnly
      ? (payload?.priorSeasonLeagueIds ?? []).flatMap((leagueId) => {
          const league = leagueById.get(leagueId);
          return league && !isSabbaticalEligibleLeague(league) ? [league] : [];
        })
      : paidReturnLeagues.filter((league) => !league.allowsSabbatical);
    if (autoDrops.length === 0) return;
    setPriorLeagueDecisions((current) => {
      const decided = new Set(current.map((entry) => entry.leagueId));
      const additions = autoDrops
        .filter((league) => !decided.has(league.id))
        .map((league) => ({ leagueId: league.id, decision: 'drop' as const }));
      if (additions.length === 0) return current;
      return [...current, ...additions];
    });
  }, [leagueById, paidReturnLeagues, payload?.priorSeasonLeagueIds, sabbaticalOnly]);

  const firstValidationMessage = (): string | null => {
    for (const league of leagues) {
      if (!league.isPlayInBased || !playInEntry[league.id]?.onExistingTeam) continue;
      if (sabbaticalOnly || !priorities.some((priority) => priority.leagueId === league.id)) {
        return `You have already been added to a ${league.name} team, so you must register for ${league.name} with that team. If this is a mistake, contact membership@trianglecurling.com ASAP.`;
      }
    }
    if (sabbaticalOnly) {
      if (sabbaticalCount > MAX_SIMULTANEOUS_SABBATICALS) {
        return sabbaticalLimitDescription;
      }
      const undecidedLastSession = lastSessionLeaguesForDecisions.filter(
        (league) => !priorLeagueDecisions.some((entry) => entry.leagueId === league.id),
      );
      if (undecidedLastSession.length > 0) {
        return `Tell us whether you are taking a sabbatical from ${undecidedLastSession[0]?.name ?? 'a league you played last session'} or dropping it.`;
      }
      const undecidedContinuing = undecidedContinuingSabbaticalIds({
        continuingSabbaticals: payload?.continuingSabbaticals ?? [],
        priorities,
        priorLeagueDecisions,
      });
      if (undecidedContinuing.length > 0) {
        const continuing = (payload?.continuingSabbaticals ?? []).find(
          (entry) => entry.leagueId === undecidedContinuing[0],
        );
        const name = continuing?.leagueName ?? 'a league you held on sabbatical';
        return `Choose whether to extend sabbatical or drop ${name} before continuing.`;
      }
      return null;
    }
    const count = desiredLeagueCount ?? 0;
    if (priorities.length === 0 && count > 0) {
      return 'Add at least one league to your priority list, or set the number of leagues to play to zero.';
    }
    if (count > priorities.length) {
      return `You asked for ${count} leagues but listed only ${priorities.length}. Add more leagues or lower the count.`;
    }
    if (restrictToFreeLeagues) {
      const paid = priorities.find((priority) => !isFreeLeague(leagueById.get(priority.leagueId)));
      if (paid) {
        const name = leagueById.get(paid.leagueId)?.name ?? 'a paid league';
        return `Basic ice privileges only include free leagues. Remove ${name} or choose league play.`;
      }
    }
    for (const priority of priorities) {
      const league = leagueById.get(priority.leagueId);
      if (!league) continue;
      const roster = countPriorityRoster(priority, registeringCurler.id);
      const expectedSize = expectedByotRosterSize(league);
      const onExistingDeclaredTeam =
        (league.isPlayInBased && playInEntry[league.id]?.onExistingTeam === true) ||
        (!league.isPlayInBased && byotEntry[league.id]?.onExistingTeam === true);
      const minPlayInSize =
        expectedSize != null ? Math.min(MIN_PLAY_IN_ROSTER_SIZE, expectedSize) : MIN_PLAY_IN_ROSTER_SIZE;
      if (league.isPlayInBased && !onExistingDeclaredTeam && roster.total === 0) {
        return `Include at least one person on your ${league.name} roster.`;
      }
      if (league.isPlayInBased && !onExistingDeclaredTeam && roster.total < minPlayInSize) {
        return `${league.name} needs at least ${minPlayInSize} players on the team to enter.`;
      }
      if (
        league.leagueType === 'bring_your_own_team' &&
        !league.isPlayInBased &&
        !onExistingDeclaredTeam &&
        expectedSize != null &&
        roster.total !== expectedSize
      ) {
        return `${league.name} needs a full team of ${expectedSize}.`;
      }
      if (isDoublesTeamSabbaticalLeague(league)) {
        const alreadyTeamSab = teamSabbaticalsAlreadyRegistered.find((entry) => entry.leagueId === league.id);
        const ownSab = priorLeagueDecisions.some(
          (entry) => entry.leagueId === league.id && entry.decision === 'sabbatical',
        );
        if (alreadyTeamSab || ownSab) {
          const continuingPartner = (payload?.continuingSabbaticals ?? []).find(
            (entry) => entry.leagueId === league.id,
          );
          const priorPartner = payload?.priorDoublesPartnerByLeagueId?.[league.id];
          const sabbaticalPartnerId =
            alreadyTeamSab?.partnerMemberId ??
            continuingPartner?.partnerMemberId ??
            priorPartner?.memberId ??
            null;
          const sabbaticalPartnerName =
            alreadyTeamSab?.partnerName ??
            continuingPartner?.partnerName ??
            priorPartner?.name ??
            'your sabbatical partner';
          const listedIds = new Set(
            (priority.teamRosterPlacements ?? []).map((placement) => placement.memberId),
          );
          if (sabbaticalPartnerId != null && listedIds.has(sabbaticalPartnerId)) {
            return alreadyTeamSab
              ? `Your doubles team with ${sabbaticalPartnerName} already has a sabbatical registered for ${league.name}. Choose a different partner to register a new team.`
              : `Your doubles team with ${sabbaticalPartnerName} is on sabbatical for ${league.name}. Choose a different partner to register a new team, or remove the sabbatical to return together.`;
          }
        }
      }
    }
    const undecided = undecidedPriorLeagueIds({
      priorSeasonLeagueIds: payload?.priorSeasonLeagueIds ?? [],
      priorities,
      priorLeagueDecisions,
      leagues,
    });
    if (undecided.length > 0) {
      const name = leagueById.get(undecided[0])?.name ?? 'a league you played last session';
      return `Tell us whether you are taking a sabbatical from ${name} or dropping it.`;
    }
    const undecidedContinuing = undecidedContinuingSabbaticalIds({
      continuingSabbaticals: payload?.continuingSabbaticals ?? [],
      priorities,
      priorLeagueDecisions,
    });
    if (undecidedContinuing.length > 0) {
      const continuing = (payload?.continuingSabbaticals ?? []).find(
        (entry) => entry.leagueId === undecidedContinuing[0],
      );
      const name = continuing?.leagueName ?? 'a league you held on sabbatical';
      return `Choose whether to return, extend sabbatical, or drop ${name} before continuing.`;
    }
    const superfluous = evaluation.entries.find((entry) => entry.label === 'superfluous');
    if (superfluous) {
      const name = leagueById.get(superfluous.leagueId)?.name ?? 'A league';
      return (registrationState ?? payload?.registrationState) === 'open'
        ? `${name} is below the leagues that already fill the number you asked for. Remove it, or move it higher.`
        : `${name} is below the leagues that already fill the number you asked for. Remove it, or move it higher if you want it as a switch with guaranteed fallback.`;
    }
    return null;
  };

  const hasTuesdaySelected =
    !sabbaticalOnly &&
    !restrictToFreeLeagues &&
    priorities.some((priority) => leagueById.get(priority.leagueId)?.isPlayInBased === true);
  const backupWaitlistOptions = useMemo(
    () =>
      hasTuesdaySelected
        ? tuesdayBackupWaitlistOptions({
            eligibleLeagues,
            evaluation,
            existingWaitlistEntries: payload?.existingWaitlistEntries,
            currentTopWaitlistId: payload?.currentTopWaitlistId,
          })
        : [],
    [hasTuesdaySelected, eligibleLeagues, evaluation, payload?.existingWaitlistEntries, payload?.currentTopWaitlistId],
  );
  const hasExistingWaitlists = useMemo(
    () => backupWaitlistOptions.some((option) => option.isExisting),
    [backupWaitlistOptions],
  );
  const hasActiveByotWaitlist = useMemo(
    () => backupWaitlistOptions.some((option) => option.isExisting && option.isByot),
    [backupWaitlistOptions],
  );
  const effectiveBackupWaitlistId = useMemo(() => {
    if (!hasTuesdaySelected || backupWaitlistOptions.length === 0) return null;
    const validIds = new Set(backupWaitlistOptions.map((option) => option.waitlistId));
    if (backupWaitlistTouched) {
      if (tuesdayBackupWaitlistId == null) return null;
      return validIds.has(tuesdayBackupWaitlistId) ? tuesdayBackupWaitlistId : null;
    }
    return initialTuesdayBackupWaitlistId({
      savedWaitlistId: tuesdayBackupWaitlistId,
      currentTopWaitlistId: payload?.currentTopWaitlistId,
      options: backupWaitlistOptions,
    });
  }, [
    hasTuesdaySelected,
    backupWaitlistOptions,
    backupWaitlistTouched,
    tuesdayBackupWaitlistId,
    payload?.currentTopWaitlistId,
  ]);
  const showTuesdayBackupWaitlist = hasTuesdaySelected && backupWaitlistOptions.length > 0;

  const handleContinue = async () => {
    const message = firstValidationMessage();
    if (message) {
      setValidationMessage(message);
      return;
    }
    setValidationMessage(null);
    try {
      await onSave({
        desiredLeagueCount: sabbaticalOnly
          ? null
          : desiredLeagueCount && desiredLeagueCount > 0
            ? desiredLeagueCount
            : null,
        priorities: sabbaticalOnly ? [] : priorities,
        priorLeagueDecisions: omitLeaveBehindDecisionsForListedLeagues(
          priorLeagueDecisions,
          sabbaticalOnly ? [] : priorities,
          indexLeaguesById(leagues),
        ),
        basicIceFallbackInterest:
          !allowsBasicIceFallback || evaluation.guaranteedCount > 0 ? null : basicIceFallbackInterest,
        tuesdayBackupWaitlistId: showTuesdayBackupWaitlist ? effectiveBackupWaitlistId : null,
      });
    } catch (error) {
      showAlert(
        error instanceof Error ? error.message : 'Unable to save your league priorities.',
        'error',
        'Save failed',
      );
    }
  };

  if (!payload) {
    return <InlineStateMessage title="Loading leagues..." />;
  }

  const showBasicIceFallback = allowsBasicIceFallback && evaluation.guaranteedCount === 0;
  const showLeaguePicker = !sabbaticalOnly && eligibleLeagues.length > 0;
  const showEmptyEligible =
    !showLeaguePicker &&
    lastSessionLeaguesForDecisions.length === 0 &&
    sabbaticalsToShow.length === 0 &&
    teamSabbaticalsAlreadyRegistered.length === 0;

  const missingExistingPlayInLeagues = leagues.filter(
    (league) =>
      league.isPlayInBased === true &&
      playInEntry[league.id]?.onExistingTeam === true &&
      (sabbaticalOnly || !priorities.some((priority) => priority.leagueId === league.id)),
  );

  return (
    <div className="space-y-6">
      {missingExistingPlayInLeagues.map((league) => (
        <div
          key={`missing-play-in-${league.id}`}
          className="app-alert-warning"
          role="alert"
        >
          <p className="font-semibold">
            You have already been added to a {league.name} team.
          </p>
          <p className="mt-1">
            To continue, go back and choose league play so you register for {league.name} with that team. If this is a
            mistake, contact{' '}
            <a className="font-medium underline" href="mailto:membership@trianglecurling.com">
              membership@trianglecurling.com
            </a>{' '}
            ASAP.
          </p>
        </div>
      ))}
      {showEmptyEligible ? (
        <PublicStateCard
          title="No eligible leagues"
          description={
            sabbaticalOnly
              ? 'There are no sabbatical-eligible leagues for this curler this session. You can continue to review your registration.'
              : restrictToFreeLeagues
              ? 'There are no free leagues available for this curler this session. You can continue to review your registration.'
              : 'There are no leagues available for this curler\'s age and experience path this session. You can continue to review your registration.'
          }
          tone="warning"
        />
      ) : (
        <>
          {showLeaguePicker ? (
          <FormField
            label="How many leagues do you want to play?"
            htmlFor={countInputId}
            tone="public"
            required
            helperText={
              restrictToFreeLeagues
                ? 'Only free leagues are included with basic ice privileges. We will place you in up to this many, working down your list.'
                : 'We will place you in up to this many leagues, working down your list.'
            }
            helperPlacement="after-label"
          >
            <ChoiceInput
              inputId={countInputId}
              layout="inline"
              value={desiredLeagueCount}
              onChange={(next) => {
                setDesiredLeagueCount(typeof next === 'number' ? next : null);
                setValidationMessage(null);
              }}
              options={[
                ...(restrictToFreeLeagues ? [{ value: 0, label: '0' }] : []),
                ...Array.from({ length: maxSelectableCount }, (_, index) => ({
                  value: index + 1,
                  label: String(index + 1),
                })),
              ]}
            />
          </FormField>
          ) : null}

          {lastSessionLeaguesForDecisions.length > 0 ? (
            <div role="group" aria-labelledby={paidReturnLabelId} className="space-y-3">
              <div>
                <h2 id={paidReturnLabelId} className="app-section-title">
                  Last session leagues
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  {sabbaticalOnly
                    ? 'Take a sabbatical to hold your return right, or drop the league. You can hold at most two sabbaticals.'
                    : 'Basic ice privileges cannot keep a guaranteed return to a paid league. Take a sabbatical or drop each of these.'}
                </p>
              </div>
              {lastSessionLeaguesForDecisions.map((league) => {
                const schedule = leagueScheduleText(league);
                const decision =
                  priorLeagueDecisions.find((entry) => entry.leagueId === league.id)?.decision ?? null;
                const sabbaticalAvailable = canTakeAnotherSabbatical(league.id);
                return (
                <div key={league.id} className="app-card space-y-3 p-4">
                  <div>
                    <div className="font-medium text-gray-900">{league.name}</div>
                    {schedule ? <p className="mt-1 text-sm text-gray-600">{schedule}</p> : null}
                  </div>
                  <ChoiceInput
                    layout="block"
                    ariaLabel={`Sabbatical or drop for ${league.name}`}
                    value={decision}
                    onChange={(next) => {
                      if (next === 'sabbatical' || next === 'drop') {
                        setSabbaticalDecision(league.id, next);
                      }
                    }}
                    options={[
                      {
                        value: 'sabbatical',
                        label: 'Take a sabbatical',
                        description: sabbaticalAvailable
                          ? `Hold your return right for a future session. A ${formatCurrency(payload.sabbaticalFeeMinor ?? 0)} sabbatical fee applies each session you maintain this sabbatical.`
                          : sabbaticalLimitDescription,
                        disabled: !sabbaticalAvailable,
                      },
                      {
                        value: 'drop',
                        label: 'Drop the league',
                        description: 'Give up your return right. You can rejoin later through the waitlist.',
                      },
                    ]}
                  />
                </div>
                );
              })}
            </div>
          ) : null}

          {showLeaguePicker ? (
          <div role="group" aria-labelledby={listLabelId} className="space-y-3">
            <div>
              <h2 id={listLabelId} className="app-section-title">
                Your league priority list
              </h2>
            </div>

            {priorities.length === 0 ? (
              <InlineStateMessage
                title="Your list is empty"
                description={
                  restrictToFreeLeagues
                    ? 'Add any free leagues you want, most wanted first.'
                    : 'Add the leagues you want to play, most wanted first.'
                }
              />
            ) : (
              <SortableList
                items={priorities}
                itemNoun="league"
                getId={(priority) => priority.leagueId}
                getItemLabel={(priority) => leagueById.get(priority.leagueId)?.name ?? 'League'}
                canDropOnItem={(active, over) => canReorderPriorityDrop(active, over, leagues)}
                onReorder={(next) => {
                  setPriorities(reorderPriorities(next, leagues));
                  setValidationMessage(null);
                }}
                renderItem={({ item, index, dragHandle, isInvalidDropTarget }) => {
                  const league = leagueById.get(item.leagueId);
                  if (!league) return null;
                  const label = labelByLeagueId.get(item.leagueId) ?? 'subject_to_availability';
                  const needsRoster =
                    league.leagueType === 'bring_your_own_team' || league.isPlayInBased === true;
                  const playInSummary = playInEntry[league.id];
                  const declaredTeamSummary = league.isPlayInBased === true ? playInSummary : byotEntry[league.id];
                  const onExistingDeclaredTeam =
                    declaredTeamSummary?.onExistingTeam === true && declaredTeamSummary.existingTeam != null;
                  const onExistingByotTeam = !league.isPlayInBased && byotEntry[league.id]?.onExistingTeam === true;
                  const existingDeclaredTeamIsFull =
                    onExistingDeclaredTeam &&
                    !playInEntryTeamIsJoinable(
                      declaredTeamSummary.existingTeam,
                      declaredTeamSummary.teamSize ?? expectedByotRosterSize(league),
                    );
                  const continuingDoublesSabbaticalReturn = isDoublesTeamSabbaticalLeague(league)
                    ? (payload?.continuingSabbaticals ?? []).find(
                        (entry) =>
                          entry.leagueId === league.id &&
                          entry.partnerMemberId != null &&
                          !priorLeagueDecisions.some(
                            (decision) =>
                              decision.leagueId === league.id &&
                              (decision.decision === 'sabbatical' || decision.decision === 'drop'),
                          ),
                      )
                    : undefined;
                  const lockedTeamMembers = onExistingDeclaredTeam
                    ? declaredTeamSummary.existingTeam?.members
                    : continuingDoublesSabbaticalReturn?.partnerMemberId != null
                      ? [
                          {
                            memberId: continuingDoublesSabbaticalReturn.partnerMemberId,
                            memberName:
                              continuingDoublesSabbaticalReturn.partnerName ??
                              memberNameById.get(continuingDoublesSabbaticalReturn.partnerMemberId) ??
                              'Teammate',
                          },
                        ]
                      : undefined;
                  const canMoveUp = canMovePriority(priorities, item.leagueId, 'up', leagues);
                  const canMoveDown = canMovePriority(priorities, item.leagueId, 'down', leagues);
                  const moveUpTitle = priorityMoveButtonTitle(
                    priorities,
                    item.leagueId,
                    'up',
                    leagues,
                    league.name,
                  );
                  const moveDownTitle = priorityMoveButtonTitle(
                    priorities,
                    item.leagueId,
                    'down',
                    leagues,
                    league.name,
                  );
                  const isLockedPlayInTeam = league.isPlayInBased === true && onExistingDeclaredTeam;
                  return (
                    <div
                      className={`app-card space-y-3 p-4 transition-[opacity,filter] ${
                        isInvalidDropTarget ? 'pointer-events-none opacity-40 grayscale' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="pt-1">{dragHandle}</div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-gray-500">{index + 1}.</span>
                            <span className="font-medium text-gray-900">{league.name}</span>
                            <GuaranteeChip
                              label={label}
                              league={league}
                              onExistingTeam={onExistingByotTeam}
                              ariaDescribedBy={
                                isByotGuaranteedReturnCaveat(label, league, {
                                  onExistingTeam: onExistingByotTeam,
                                })
                                  ? byotGuaranteedReturnFootnoteId(league, byotReturnCaveatIdPrefix)
                                  : undefined
                              }
                            />
                          </div>
                          <p className="mt-1 text-sm text-gray-600">
                            {leagueRowSubtitle(league, discountClaims)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            title={
                              isLockedPlayInTeam
                                ? `You have already been added to a ${league.name} team. Contact membership@trianglecurling.com ASAP if this is a mistake.`
                                : undefined
                            }
                            className="inline-flex"
                          >
                            <Button
                              type="button"
                              variant="secondary"
                              disabled={isLockedPlayInTeam}
                              onClick={() => void requestRemoval(league)}
                            >
                              Remove
                            </Button>
                          </span>
                          <div className="flex flex-col">
                            <span title={moveUpTitle} className="inline-flex">
                              <button
                                type="button"
                                aria-label={moveUpTitle ?? `Move ${league.name} up`}
                                disabled={!canMoveUp}
                                onClick={() => moveLeague(league.id, 'up')}
                                className="inline-flex h-7 w-8 items-center justify-center rounded-md text-gray-500 transition-colors enabled:hover:bg-gray-100 enabled:hover:text-gray-800 disabled:cursor-not-allowed disabled:opacity-40 dark:enabled:hover:bg-gray-700 dark:enabled:hover:text-gray-100"
                              >
                                <HiChevronUp className="h-4 w-4" aria-hidden />
                              </button>
                            </span>
                            <span title={moveDownTitle} className="inline-flex">
                              <button
                                type="button"
                                aria-label={moveDownTitle ?? `Move ${league.name} down`}
                                disabled={!canMoveDown}
                                onClick={() => moveLeague(league.id, 'down')}
                                className="inline-flex h-7 w-8 items-center justify-center rounded-md text-gray-500 transition-colors enabled:hover:bg-gray-100 enabled:hover:text-gray-800 disabled:cursor-not-allowed disabled:opacity-40 dark:enabled:hover:bg-gray-700 dark:enabled:hover:text-gray-100"
                              >
                                <HiChevronDown className="h-4 w-4" aria-hidden />
                              </button>
                            </span>
                          </div>
                        </div>
                      </div>
                      {onExistingDeclaredTeam && declaredTeamSummary.existingTeam ? (
                        <RegistrationPlayInExistingTeamNotice
                          leagueName={league.name}
                          summary={declaredTeamSummary}
                        />
                      ) : null}
                      {needsRoster && !existingDeclaredTeamIsFull ? (
                        <PriorityRosterField
                          league={league}
                          priority={item}
                          inputId={`priority-roster-${league.id}`}
                          registeringCurler={registeringCurler}
                          memberNameById={memberNameById}
                          required={!league.isPlayInBased}
                          helperText={
                            onExistingDeclaredTeam
                              ? 'You can add remaining players. Teammates already on this team cannot be removed here.'
                              : continuingDoublesSabbaticalReturn
                              ? 'Locked to your doubles team from your sabbatical. Choose Extend team sabbatical or Drop below to register with a different partner.'
                              : declaredTeamSummary?.priorSessionTeam
                              ? 'Pre-filled from your team last session.'
                              : league.isPlayInBased
                              ? league.format === 'doubles'
                                ? 'List both players to enter as a team.'
                                : 'List 3 or 4 players to enter as a team.'
                              : 'Guaranteed return requires a full roster of returning players. Teams with new players go on the waitlist.'
                          }
                          playInCommittedOtherMemberTeams={declaredTeamSummary?.committedOtherMemberTeams}
                          playInCommittedOtherMemberIds={declaredTeamSummary?.committedOtherMemberIds}
                          lockPlayInTeamMembers={lockedTeamMembers}
                          onChange={(update) => updateRoster(league.id, update)}
                        />
                      ) : null}
                    </div>
                  );
                }}
              />
            )}

            {byotReturnFootnotes.length > 0 ? (
              <div className="space-y-1">
                {byotReturnFootnotes.map((footnote) => (
                  <p key={footnote.id} id={footnote.id} className="text-sm text-gray-600">
                    {footnote.text}
                  </p>
                ))}
              </div>
            ) : null}

            {removalPrompt ? (
              <ConfirmDialog
                isOpen
                title="Remove league"
                message={`You played ${removalPrompt.league.name} last session. What would you like to do with your spot?`}
                confirmText="Confirm"
                cancelText="Cancel"
                confirmDisabled={removalPrompt.decision == null}
                onConfirm={() => applyRemoval(removalPrompt.league.id, removalPrompt.decision)}
                onCancel={() => setRemovalPrompt(null)}
              >
                <ChoiceInput
                  layout="block"
                  ariaLabel={`Sabbatical or drop for ${removalPrompt.league.name}`}
                  value={removalPrompt.decision}
                  onChange={(next) =>
                    setRemovalPrompt((current) =>
                      current ? { ...current, decision: next === 'sabbatical' ? 'sabbatical' : 'drop' } : current,
                    )
                  }
                  options={[
                    {
                      value: 'sabbatical',
                      label: isDoublesTeamSabbaticalLeague(removalPrompt.league)
                        ? 'Take a team sabbatical'
                        : 'Take a sabbatical',
                      description: canTakeAnotherSabbatical(removalPrompt.league.id)
                        ? isDoublesTeamSabbaticalLeague(removalPrompt.league)
                          ? (() => {
                              const partnerName = payload?.priorDoublesPartnerByLeagueId?.[removalPrompt.league.id]?.name;
                              const teamLabel = partnerName ? `your doubles team's return right (with ${partnerName})` : "your doubles team's return right";
                              return `Hold ${teamLabel} for a future session. A ${formatCurrency(payload?.sabbaticalFeeMinor ?? 0)} sabbatical fee applies — only one teammate needs to register it. You can still add ${removalPrompt.league.name} with a different partner.`;
                            })()
                          : `Hold your return right for a future session. A ${formatCurrency(payload?.sabbaticalFeeMinor ?? 0)} sabbatical fee applies each session you maintain this sabbatical.`
                        : sabbaticalLimitDescription,
                      disabled: !canTakeAnotherSabbatical(removalPrompt.league.id),
                    },
                    {
                      value: 'drop',
                      label: 'Drop the league',
                      description: 'Give up your return right. You can rejoin later through the waitlist.',
                    },
                  ]}
                />
              </ConfirmDialog>
            ) : null}

            {addableLeagues.length > 0 ? (
              <FormField
                label="Add a league or instructional program"
                htmlFor={addLeagueInputId}
                tone="public"
              >
                <ChoiceInput
                  inputId={addLeagueInputId}
                  layout="popover"
                  value={null}
                  placeholder={restrictToFreeLeagues ? 'Select a free league' : 'Select a league'}
                  onChange={(next) => {
                    if (typeof next === 'number') addLeague(next);
                  }}
                  options={addableLeagues.map((league) => ({
                    value: league.id,
                    label:
                      (registrationState ?? payload?.registrationState) === 'open'
                        ? `${league.name} · ${leagueCatalogAvailabilityLabel(league)}`
                        : league.name,
                    description: leagueRowSubtitle(league, discountClaims),
                  }))}
                />
              </FormField>
            ) : null}
          </div>
          ) : null}

          {showTuesdayBackupWaitlist ? (
            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 dark:border-gray-700 dark:bg-gray-800/40">
              <FormField
                label="Tuesday League back-up waitlist"
                htmlFor={backupWaitlistInputId}
                tone="public"
                helperText={
                  hasActiveByotWaitlist
                    ? 'Optional. Because you selected Tuesday Evening, we recommend choosing a waitlist for a back-up league in the event of relegation from the Tuesday League. Team waitlists stay prioritized ahead of individual waitlists.'
                    : 'Optional. Because you selected Tuesday Evening, we recommend choosing a waitlist for a back-up league in the event of relegation from the Tuesday League.'
                }
                helperPlacement="after-label"
              >
                <ChoiceInput
                  inputId={backupWaitlistInputId}
                  layout="popover"
                  value={effectiveBackupWaitlistId ?? '__none__'}
                  placeholder="None (no backup waitlist)"
                  onChange={(next) => {
                    setBackupWaitlistTouched(true);
                    if (next === '__none__' || next == null) {
                      setTuesdayBackupWaitlistId(null);
                    } else if (typeof next === 'number') {
                      setTuesdayBackupWaitlistId(next);
                    }
                    setValidationMessage(null);
                  }}
                  options={[
                    ...(!hasExistingWaitlists
                      ? [
                          {
                            value: '__none__' as const,
                            label: 'None',
                            description: 'Do not join a backup waitlist right now.',
                          },
                        ]
                      : []),
                    ...backupWaitlistOptions.map((option) => {
                      const blockedByByot = hasActiveByotWaitlist && !option.isByot;
                      const positionSuffix =
                        option.position != null && option.queueTotal != null
                          ? ` (#${option.position} of ${option.queueTotal})`
                          : '';
                      const description = blockedByByot
                        ? 'Team waitlists stay prioritized ahead of individual waitlists.'
                        : option.isCurrentTop
                          ? `Currently your #1 priority waitlist${positionSuffix}`
                          : option.isExisting
                            ? `Already on this waitlist${positionSuffix} · will move to #1 priority`
                            : hasExistingWaitlists
                              ? 'Join this waitlist at #1 priority (your other waitlists stay below it).'
                              : 'Join this waitlist as your #1 priority.';
                      return {
                        value: option.waitlistId,
                        label: option.leagueName,
                        description,
                        disabled: blockedByByot,
                      };
                    }),
                  ]}
                />
              </FormField>
            </div>
          ) : null}

            {sabbaticalsToShow.length > 0 || teamSabbaticalsAlreadyRegistered.length > 0 ? (
              <div role="group" aria-labelledby={sabbaticalsLabelId} className="space-y-3">
                <h2 id={sabbaticalsLabelId} className="app-section-title">
                  Sabbaticals
                </h2>
                {teamSabbaticalsAlreadyRegistered.map((entry) => (
                  <div key={`team-sab-${entry.sabbaticalId}`} className="app-card space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-medium text-gray-900">{entry.leagueName}</div>
                      <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-200">
                        Team sabbatical registered
                      </span>
                    </div>
                    <p className="text-sm text-gray-600">
                      {entry.registeredByName
                        ? `${entry.registeredByName} has already registered your doubles team sabbatical for this session ($0.00 due from you).`
                        : entry.partnerName
                          ? `Your doubles team sabbatical with ${entry.partnerName} has already been registered for this session ($0.00 due from you).`
                          : 'Your doubles team sabbatical has already been registered for this session ($0.00 due from you).'}
                      {!sabbaticalOnly
                        ? ` You can still add ${entry.leagueName} to your priority list with a different partner (waitlist / subject to availability).`
                        : ''}
                    </p>
                  </div>
                ))}
                {sabbaticalsToShow.map((entry) => {
                  const feeText = formatCurrency(entry.sabbaticalFeeMinor);
                  const canReturnToList =
                    !sabbaticalOnly && (!restrictToFreeLeagues || isFreeLeague(leagueById.get(entry.leagueId)));
                  const sabbaticalAvailable = entry.canExtend && canTakeAnotherSabbatical(entry.leagueId);
                  const isAlreadyOnList = priorities.some((priority) => priority.leagueId === entry.leagueId);
                  const teamSuffix = entry.isDoublesTeam && entry.partnerName ? ` with ${entry.partnerName}` : '';
                  return (
                    <div key={entry.leagueId} className="app-card space-y-3 p-4">
                      <div>
                        <div className="font-medium text-gray-900">{entry.leagueName}</div>
                        <p className="mt-1 text-sm text-gray-600">
                          {entry.kind !== 'continuing'
                            ? entry.isDoublesTeam
                              ? `Holding a doubles team sabbatical${teamSuffix} (${feeText} this session — only one teammate needs to register it). You can still add ${entry.leagueName} with a different partner.`
                              : `Holding a sabbatical for this league (${feeText} this session).`
                            : sabbaticalOnly
                              ? `You held a ${entry.isDoublesTeam ? `doubles team sabbatical${teamSuffix}` : 'sabbatical'} for this league last session. Extend it (${feeText} this session) or drop it.`
                              : canReturnToList
                                ? `You held a ${entry.isDoublesTeam ? `doubles team sabbatical${teamSuffix}` : 'sabbatical'} for this league last session. Extend it (${feeText} this session), return with guaranteed return, or drop it.`
                                : `You held a ${entry.isDoublesTeam ? `doubles team sabbatical${teamSuffix}` : 'sabbatical'} for this league last session. Extend it (${feeText} this session) or drop it. Basic ice privileges cannot return you to a paid league.`}
                        </p>
                        {entry.kind === 'continuing' &&
                        entry.decision === 'sabbatical' &&
                        entry.extensionBlockedMessage ? (
                          <FormFieldMessage tone="public" intent="error">
                            {entry.extensionBlockedMessage}
                          </FormFieldMessage>
                        ) : null}
                      </div>
                      {entry.kind === 'continuing' ? (
                        <ChoiceInput
                          layout="block"
                          ariaLabel={`Sabbatical decision for ${entry.leagueName}`}
                          value={entry.decision}
                          onChange={(next) => {
                            if (next === 'return' || next === 'sabbatical' || next === 'drop') {
                              applyContinuingSabbaticalChoice(entry.leagueId, next);
                            }
                          }}
                          options={[
                            {
                              value: 'sabbatical',
                              label: entry.isDoublesTeam ? 'Extend team sabbatical' : 'Extend sabbatical',
                              description: sabbaticalAvailable
                                ? entry.isDoublesTeam
                                  ? `Keep your doubles team's return right${teamSuffix} for a future session. A ${feeText} sabbatical fee applies — only one teammate needs to register it.`
                                  : `Keep your return right for a future session. A ${feeText} sabbatical fee applies this session.`
                                : !entry.canExtend
                                  ? entry.extensionBlockedMessage ??
                                    'The configured sabbatical duration limit has been reached for this league.'
                                  : sabbaticalLimitDescription,
                              disabled: !sabbaticalAvailable,
                            },
                            ...(canReturnToList
                              ? [
                                  {
                                    value: 'return' as const,
                                    label: 'Return to this league',
                                    description: 'Add it to your priority list with guaranteed return.',
                                  },
                                ]
                              : []),
                            {
                              value: 'drop',
                              label: 'Drop',
                              description: 'Give up your return right. You can rejoin later through the waitlist.',
                            },
                          ]}
                        />
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {canReturnToList ? (
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() => returnFromSabbatical(entry.leagueId)}
                            >
                              {isAlreadyOnList ? 'Cancel team sabbatical' : 'Return to priority list'}
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setSabbaticalDecision(entry.leagueId, 'drop')}
                          >
                            Drop instead
                          </Button>
                        </div>
                      )}
                      {entry.kind === 'continuing' &&
                      !entry.canExtend &&
                      entry.extensionBlockedMessage &&
                      entry.decision !== 'sabbatical' ? (
                        <FormFieldMessage tone="public" intent="error">
                          {entry.extensionBlockedMessage}
                        </FormFieldMessage>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}

          {showBasicIceFallback ? (
            <FormCheckbox
              tone="public"
              label="I want basic ice privileges if I cannot be placed in any league"
              checked={basicIceFallbackInterest}
              onChange={setBasicIceFallbackInterest}
              helperText="Basic ice privileges allow unlimited sparing, practice, daytime leagues, and early morning sessions."
            />
          ) : null}
        </>
      )}

      {omittedWaitlists.length > 0 && !sabbaticalOnly ? (
        <div
          className="app-alert border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200"
          role="status"
        >
          {omittedWaitlistNotice(omittedWaitlists)}
        </div>
      ) : null}

      {validationMessage ? (
        <FormFieldMessage tone="public" intent="error">
          {validationMessage}
        </FormFieldMessage>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button type="button" disabled={saving} onClick={() => void handleContinue()}>
          {continueLabel}
        </Button>
      </div>
    </div>
  );
}

/** Shape actually consumed from the play-in preview endpoint. */
type RegistrantPlayInEntrySummaryLike = RegistrationPlayInEntrySummary;
