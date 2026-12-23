export type RegistrationResumeOffer = 'none' | 'server' | 'local';

export type RegistrationStartScreenMode =
  | 'loading'
  | 'resume'
  | 'already_registered_self'
  | 'closed'
  | 'fresh_start';

export type RegistrationShellResumePayload = {
  id: number;
  registration: {
    season_id: number;
    session_id: number;
    status: string;
    curler_member_id: number | null;
    submitted_by_member_id: number | null;
    demographics_current_confirmed: number;
    guardian_email: string | null;
    returning_member_answer?: number | null;
  };
  isMinor: boolean;
  nameTagComplete?: boolean;
};

export type RegistrationResumePointerV1 = {
  v: 1;
  seasonId: number;
  sessionId: number;
  registrationId: number | null;
  step: string;
};

export type LocalRegistrationDraftResumeShape = {
  seasonId: number;
  sessionId: number;
  returningAnswer: 'no';
  step: string;
};

export type RegistrationMembershipPaymentResumeShape = {
  selection: {
    membershipOption: 'none' | 'regular' | 'social' | 'regular_spare_only' | 'junior_recreational';
    experienceType: 'none_or_minimal' | 'specified_years' | 'known_existing' | null;
    experienceSelfReportedYears?: number | null;
  };
  icePrivilegesChoice: 'none' | 'league_play' | 'basic_ice';
  hasLifetimeMembership?: boolean;
  knownExperienceYears?: number;
  noMembershipEligible?: boolean;
  existingSeasonMembership?: 'regular' | 'social' | 'junior_recreational' | null;
};

export const REGISTRATION_FLOW_STEPS = new Set([
  'identity',
  'policies',
  'demographics',
  'name-tag',
  'guardian',
  'membership',
  'discounts',
  'experience',
  'basic-ice',
  'league-priority-intro',
  'league-priority',
  'review',
]);

/** Square/Stripe return pages that must stay reachable after the registration window closes. */
export function isRegistrationCheckoutReturnStep(step: string): boolean {
  return step === 'success' || step === 'cancel';
}

const DRAFT_RESUME_STATUSES = new Set([
  'identity_incomplete',
  'policies_incomplete',
  'demographics_incomplete',
  'shell_complete',
]);

export function isDraftRegistrationResumeStatus(status: string): boolean {
  return DRAFT_RESUME_STATUSES.has(status);
}

export function getRegistrationStartScreenMode(input: {
  startScreenPending: boolean;
  resumeOffer: RegistrationResumeOffer;
  completedSelfRegistrationId: number | null;
  registeringForSomeoneElse: boolean;
  registrationWindowOpen: boolean;
}): RegistrationStartScreenMode {
  if (input.startScreenPending) return 'loading';
  if (input.resumeOffer !== 'none') return 'resume';
  if (input.completedSelfRegistrationId != null && !input.registeringForSomeoneElse) {
    return 'already_registered_self';
  }
  if (!input.registrationWindowOpen) return 'closed';
  return 'fresh_start';
}

export function nextStepFor(payload: RegistrationShellResumePayload): string {
  const { registration } = payload;
  if (!registration.curler_member_id || !registration.submitted_by_member_id) return 'identity';

  switch (registration.status) {
    case 'identity_incomplete':
      return 'identity';
    case 'policies_incomplete':
      return 'policies';
    case 'demographics_incomplete':
      if (!registration.demographics_current_confirmed) return 'demographics';
      if (!payload.nameTagComplete) return 'name-tag';
      if (payload.isMinor && !registration.guardian_email) return 'guardian';
      return 'discounts';
    case 'shell_complete':
      return 'discounts';
    case 'submitted':
    case 'awaiting_staff_review':
    case 'awaiting_placement':
    case 'awaiting_payment':
    case 'payment_started':
    case 'paid':
    case 'confirmed':
      return 'review';
    default:
      return 'start';
  }
}

export function resumePointerMatchesDraft(
  pointer: RegistrationResumePointerV1,
  draft: { id: number; registration: { season_id: number; session_id: number } },
): boolean {
  return (
    pointer.seasonId === draft.registration.season_id &&
    pointer.sessionId === draft.registration.session_id &&
    pointer.registrationId === draft.id
  );
}

export function resumePointerMatchesGuestDraft(
  pointer: RegistrationResumePointerV1,
  draft: LocalRegistrationDraftResumeShape,
): boolean {
  return (
    pointer.registrationId === null &&
    pointer.seasonId === draft.seasonId &&
    pointer.sessionId === draft.sessionId &&
    draft.returningAnswer === 'no'
  );
}

export function membershipNeedsSabbaticalStep(input: {
  membershipOption: RegistrationMembershipPaymentResumeShape['selection']['membershipOption'] | null | undefined;
  icePrivilegesChoice?: RegistrationMembershipPaymentResumeShape['icePrivilegesChoice'] | null;
  noMembershipEligible?: boolean;
}): boolean {
  if (input.membershipOption === 'none') return true;
  if (input.membershipOption === 'social' && input.noMembershipEligible === true) return true;
  return (
    input.membershipOption === 'regular' &&
    input.icePrivilegesChoice === 'none' &&
    input.noMembershipEligible === true
  );
}

/**
 * Guest membership preview reports schema-default ice privileges (`none`) even
 * after a curler chose league play. Treat that value as unset unless the local
 * registration state actually recorded no ice privileges.
 */
export function registrationLeagueStepIsSabbaticalOnly(input: {
  membershipOption?: RegistrationMembershipPaymentResumeShape['selection']['membershipOption'] | null;
  membershipChoice?: 'none' | 'regular' | 'social' | 'junior_recreational' | null;
  localIcePrivilegesChoice?: RegistrationMembershipPaymentResumeShape['icePrivilegesChoice'] | null;
  paymentIcePrivilegesChoice?: RegistrationMembershipPaymentResumeShape['icePrivilegesChoice'] | null;
  skipsIcePrivileges?: boolean;
  isGuestLocal?: boolean;
}): boolean {
  if (
    input.membershipOption === 'none' ||
    input.membershipOption === 'social' ||
    input.membershipChoice === 'none' ||
    input.membershipChoice === 'social'
  ) {
    return true;
  }
  if (input.skipsIcePrivileges) return false;
  if (input.localIcePrivilegesChoice === 'none') return true;
  if (input.localIcePrivilegesChoice === 'league_play' || input.localIcePrivilegesChoice === 'basic_ice') {
    return false;
  }
  return input.isGuestLocal !== true && input.paymentIcePrivilegesChoice === 'none';
}

/** Social and Junior Recreational skip discounts, experience, ice privileges, and league selection. */
export function membershipSkipsLeaguePlay(
  membershipOption: RegistrationMembershipPaymentResumeShape['selection']['membershipOption'] | null | undefined,
): boolean {
  return membershipOption === 'social' || membershipOption === 'junior_recreational';
}

/** Special-link invites without league registration skip league selection entirely. */
export function specialLinkSkipsLeagueSelection(
  allowLeagueRegistration: boolean | null | undefined,
): boolean {
  return allowLeagueRegistration === false;
}

export function registrationSkipsLeagueSelection(input: {
  membershipOption?: RegistrationMembershipPaymentResumeShape['selection']['membershipOption'] | null;
  allowLeagueRegistration?: boolean | null;
}): boolean {
  return (
    membershipSkipsLeaguePlay(input.membershipOption) ||
    specialLinkSkipsLeagueSelection(input.allowLeagueRegistration)
  );
}

export type GuestApiMembershipChoice = 'regular' | 'social' | 'junior_recreational';

/** Guest APIs only persist a billable membership. Sabbatical-only is not a guest path. */
export function guestApiMembershipChoice(
  membershipChoice:
    | RegistrationMembershipPaymentResumeShape['selection']['membershipOption']
    | null
    | undefined,
): GuestApiMembershipChoice {
  if (membershipChoice === 'social' || membershipChoice === 'junior_recreational') return membershipChoice;
  return 'regular';
}

/** Basic ice privileges are only offered once a new curler reports at least this many years. */
export const BASIC_ICE_MIN_EXPERIENCE_YEARS = 1;

/** Saturday Instructional is highlighted for new curlers at or below this many years. */
export const SATURDAY_INSTRUCTIONAL_MAX_EXPERIENCE_YEARS = 1;

function specifiedExperienceYears(experienceSelfReportedYears: number | null | undefined): number | null {
  if (experienceSelfReportedYears == null) return null;
  const years = Number(experienceSelfReportedYears);
  return Number.isFinite(years) ? years : null;
}

/**
 * New curlers skip the ice-privileges picker (and auto-enter league play) unless they
 * report at least one year of experience. Returning members with a club record still
 * see ice privileges.
 */
export function experienceSkipsIcePrivilegesStep(
  experienceType: 'none_or_minimal' | 'specified_years' | 'known_existing' | null | undefined,
  experienceSelfReportedYears?: number | null,
): boolean {
  if (experienceType === 'none_or_minimal') return true;
  if (experienceType === 'specified_years') {
    const years = specifiedExperienceYears(experienceSelfReportedYears);
    return years == null || years < BASIC_ICE_MIN_EXPERIENCE_YEARS;
  }
  return false;
}

/** Highlight Saturday Instructional for new curlers with one year of experience or less. */
export function shouldRecommendSaturdayInstructional(
  experienceType: 'none_or_minimal' | 'specified_years' | 'known_existing' | null | undefined,
  experienceSelfReportedYears?: number | null,
): boolean {
  if (experienceType === 'none_or_minimal' || experienceType == null) return true;
  if (experienceType === 'specified_years') {
    const years = specifiedExperienceYears(experienceSelfReportedYears);
    return years != null && years <= SATURDAY_INSTRUCTIONAL_MAX_EXPERIENCE_YEARS;
  }
  return false;
}

export function resolvePostShellResumeStepFromPayment(
  payment: RegistrationMembershipPaymentResumeShape,
  options?: { allowLeagueRegistration?: boolean | null },
): string {
  const option = payment.selection.membershipOption;
  const skipLeagues = specialLinkSkipsLeagueSelection(options?.allowLeagueRegistration);

  if (option === 'none') return 'discounts';
  if (option === 'social') {
    return membershipNeedsSabbaticalStep({
      membershipOption: option,
      noMembershipEligible: payment.noMembershipEligible,
    })
      ? 'league-priority'
      : 'review';
  }
  if (option === 'junior_recreational') return 'review';
  if (option === 'regular_spare_only') return skipLeagues ? 'review' : 'league-priority';

  const ice = payment.icePrivilegesChoice;
  if (
    ice === 'league_play' ||
    experienceSkipsIcePrivilegesStep(
      payment.selection.experienceType,
      payment.selection.experienceSelfReportedYears,
    )
  ) {
    return skipLeagues ? 'basic-ice' : 'league-priority-intro';
  }
  if (ice === 'basic_ice') {
    return skipLeagues ? 'review' : 'league-priority';
  }

  if (payment.selection.experienceType) {
    return 'basic-ice';
  }

  if (payment.hasLifetimeMembership) {
    return (payment.knownExperienceYears ?? 0) > 0 ? 'basic-ice' : 'experience';
  }

  if (payment.existingSeasonMembership === 'regular') {
    return (payment.knownExperienceYears ?? 0) > 0 ? 'basic-ice' : 'experience';
  }

  return 'membership';
}

export function resolveResumeStepFromDraft(input: {
  draft: RegistrationShellResumePayload;
  pointer: RegistrationResumePointerV1 | null;
  membershipPayment?: RegistrationMembershipPaymentResumeShape | null;
  allowLeagueRegistration?: boolean | null;
}): string {
  if (input.pointer && resumePointerMatchesDraft(input.pointer, input.draft)) {
    return input.pointer.step;
  }

  const shellStep = nextStepFor(input.draft);
  if (shellStep !== 'discounts' || input.draft.registration.status !== 'shell_complete') {
    return shellStep;
  }

  if (input.membershipPayment) {
    return resolvePostShellResumeStepFromPayment(input.membershipPayment, {
      allowLeagueRegistration: input.allowLeagueRegistration,
    });
  }

  return shellStep;
}

export function staffRegistrationSearch(staffRegistrationId: number | null | undefined): string {
  return staffRegistrationId ? `?staffRegistrationId=${staffRegistrationId}` : '';
}

export function parseRegistrationResumePointer(raw: string | null): RegistrationResumePointerV1 | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as RegistrationResumePointerV1;
    if (parsed?.v !== 1 || !REGISTRATION_FLOW_STEPS.has(parsed.step)) return null;
    return parsed;
  } catch {
    return null;
  }
}
