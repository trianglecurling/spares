import { describe, expect, test } from 'bun:test';
import {
  getRegistrationStartScreenMode,
  isRegistrationCheckoutReturnStep,
  isDraftRegistrationResumeStatus,
  guestApiMembershipChoice,
  membershipNeedsSabbaticalStep,
  registrationLeagueStepIsSabbaticalOnly,
  membershipSkipsLeaguePlay,
  specialLinkSkipsLeagueSelection,
  registrationSkipsLeagueSelection,
  experienceSkipsIcePrivilegesStep,
  shouldRecommendSaturdayInstructional,
  nextStepFor,
  resolvePostShellResumeStepFromPayment,
  resolveResumeStepFromDraft,
  resumePointerMatchesDraft,
  resumePointerMatchesGuestDraft,
} from './registrationResume';

function shellDraft(overrides: Partial<{
  id: number;
  status: string;
  curlerMemberId: number | null;
  submittedByMemberId: number | null;
  demographicsConfirmed: number;
  guardianEmail: string | null;
  isMinor: boolean;
  returningMemberAnswer: number | null;
  nameTagComplete: boolean;
}> = {}) {
  return {
    id: overrides.id ?? 42,
    registration: {
      season_id: 1,
      session_id: 10,
      status: overrides.status ?? 'shell_complete',
      curler_member_id: overrides.curlerMemberId ?? 100,
      submitted_by_member_id: overrides.submittedByMemberId ?? 100,
      demographics_current_confirmed: overrides.demographicsConfirmed ?? 1,
      guardian_email: overrides.guardianEmail ?? null,
      returning_member_answer: overrides.returningMemberAnswer ?? 1,
    },
    isMinor: overrides.isMinor ?? false,
    nameTagComplete: overrides.nameTagComplete ?? true,
  };
}

describe('registration start screen mode', () => {
  test('in-progress registration limits the start page to resume or discard', () => {
    expect(
      getRegistrationStartScreenMode({
        startScreenPending: false,
        resumeOffer: 'server',
        completedSelfRegistrationId: 99,
        registeringForSomeoneElse: false,
        registrationWindowOpen: true,
      }),
    ).toBe('resume');
  });

  test('completed self registration allows a fresh start only for someone else', () => {
    expect(
      getRegistrationStartScreenMode({
        startScreenPending: false,
        resumeOffer: 'none',
        completedSelfRegistrationId: 99,
        registeringForSomeoneElse: false,
        registrationWindowOpen: true,
      }),
    ).toBe('already_registered_self');

    expect(
      getRegistrationStartScreenMode({
        startScreenPending: false,
        resumeOffer: 'none',
        completedSelfRegistrationId: 99,
        registeringForSomeoneElse: true,
        registrationWindowOpen: true,
      }),
    ).toBe('fresh_start');
  });

  test('checkout return pages stay available after the registration window closes', () => {
    expect(isRegistrationCheckoutReturnStep('success')).toBe(true);
    expect(isRegistrationCheckoutReturnStep('cancel')).toBe(true);
    expect(isRegistrationCheckoutReturnStep('start')).toBe(false);
    expect(isRegistrationCheckoutReturnStep('review')).toBe(false);
  });

  test('a new registration is offered only when no draft is in progress', () => {
    expect(
      getRegistrationStartScreenMode({
        startScreenPending: false,
        resumeOffer: 'none',
        completedSelfRegistrationId: null,
        registeringForSomeoneElse: false,
        registrationWindowOpen: true,
      }),
    ).toBe('fresh_start');
  });
});

describe('registration resume targeting', () => {
  test('completed registrations are not treated as draft resume targets', () => {
    expect(isDraftRegistrationResumeStatus('shell_complete')).toBe(true);
    expect(isDraftRegistrationResumeStatus('awaiting_payment')).toBe(false);
    expect(isDraftRegistrationResumeStatus('confirmed')).toBe(false);
  });

  test('resume pointer must match the active draft id', () => {
    const pointer = {
      v: 1 as const,
      seasonId: 1,
      sessionId: 10,
      registrationId: 42,
      step: 'discounts',
    };
    const draft = shellDraft({ id: 42 });

    expect(resumePointerMatchesDraft(pointer, draft)).toBe(true);
    expect(resumePointerMatchesDraft({ ...pointer, registrationId: 7 }, draft)).toBe(false);
  });

  test('guest resume pointer never matches a server draft id', () => {
    const pointer = {
      v: 1 as const,
      seasonId: 1,
      sessionId: 10,
      registrationId: null,
      step: 'discounts',
    };

    expect(
      resumePointerMatchesGuestDraft(pointer, {
        seasonId: 1,
        sessionId: 10,
        returningAnswer: 'no',
        step: 'membership',
      }),
    ).toBe(true);
    expect(resumePointerMatchesDraft(pointer, shellDraft())).toBe(false);
  });

  test('continue resolves to the saved step for the active draft, not a completed registration', () => {
    const draft = shellDraft({ status: 'shell_complete' });
    const pointer = {
      v: 1 as const,
      seasonId: 1,
      sessionId: 10,
      registrationId: 42,
      step: 'discounts',
    };

    expect(
      resolveResumeStepFromDraft({
        draft,
        pointer,
      }),
    ).toBe('discounts');
    expect(nextStepFor(draft)).toBe('discounts');
  });

  test('new and returning members continue to the name tag step after confirmed demographics', () => {
    expect(
      nextStepFor(
        shellDraft({
          status: 'demographics_incomplete',
          returningMemberAnswer: 0,
          nameTagComplete: false,
        }),
      ),
    ).toBe('name-tag');

    expect(
      nextStepFor(
        shellDraft({
          status: 'demographics_incomplete',
          returningMemberAnswer: 0,
          nameTagComplete: true,
        }),
      ),
    ).toBe('discounts');

    expect(
      nextStepFor(
        shellDraft({
          status: 'demographics_incomplete',
          returningMemberAnswer: 1,
          nameTagComplete: false,
        }),
      ),
    ).toBe('name-tag');

    expect(
      nextStepFor(
        shellDraft({
          status: 'demographics_incomplete',
          returningMemberAnswer: 1,
          nameTagComplete: true,
        }),
      ),
    ).toBe('discounts');
  });

  test('an existing regular season membership skips the membership step', () => {
    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular', experienceType: null },
        icePrivilegesChoice: 'none',
        existingSeasonMembership: 'regular',
        knownExperienceYears: 0,
      }),
    ).toBe('experience');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular', experienceType: null },
        icePrivilegesChoice: 'none',
        existingSeasonMembership: 'regular',
        knownExperienceYears: 3,
      }),
    ).toBe('basic-ice');
  });

  test('post-shell resume falls back to membership after discounts are saved', () => {
    const draft = shellDraft({ status: 'shell_complete' });

    expect(
      resolveResumeStepFromDraft({
        draft,
        pointer: null,
        membershipPayment: {
          selection: {
            membershipOption: 'regular',
            experienceType: null,
          },
          icePrivilegesChoice: 'none',
        },
      }),
    ).toBe('membership');
  });

  test('resolvePostShellResumeStepFromPayment maps saved membership state to the next step', () => {
    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'none', experienceType: null },
        icePrivilegesChoice: 'none',
      }),
    ).toBe('discounts');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular', experienceType: 'specified_years', experienceSelfReportedYears: 2 },
        icePrivilegesChoice: 'none',
      }),
    ).toBe('basic-ice');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular', experienceType: 'specified_years', experienceSelfReportedYears: 0.5 },
        icePrivilegesChoice: 'none',
      }),
    ).toBe('league-priority-intro');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular', experienceType: 'none_or_minimal' },
        icePrivilegesChoice: 'none',
      }),
    ).toBe('league-priority-intro');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular', experienceType: null },
        icePrivilegesChoice: 'league_play',
      }),
    ).toBe('league-priority-intro');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular', experienceType: null },
        icePrivilegesChoice: 'none',
        hasLifetimeMembership: true,
        knownExperienceYears: 2,
      }),
    ).toBe('basic-ice');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular', experienceType: null },
        icePrivilegesChoice: 'none',
        hasLifetimeMembership: true,
        knownExperienceYears: 0,
      }),
    ).toBe('experience');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'regular_spare_only', experienceType: null },
        icePrivilegesChoice: 'basic_ice',
      }),
    ).toBe('league-priority');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'social', experienceType: null },
        icePrivilegesChoice: 'none',
        noMembershipEligible: true,
      }),
    ).toBe('league-priority');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'social', experienceType: null },
        icePrivilegesChoice: 'none',
        noMembershipEligible: false,
      }),
    ).toBe('review');

    expect(
      resolvePostShellResumeStepFromPayment({
        selection: { membershipOption: 'social', experienceType: null },
        icePrivilegesChoice: 'none',
      }),
    ).toBe('review');
  });

  test('guest preview ice none does not hide league play for new curlers', () => {
    expect(
      registrationLeagueStepIsSabbaticalOnly({
        membershipOption: 'regular',
        membershipChoice: 'regular',
        localIcePrivilegesChoice: 'league_play',
        paymentIcePrivilegesChoice: 'none',
        skipsIcePrivileges: true,
        isGuestLocal: true,
      }),
    ).toBe(false);
    expect(
      registrationLeagueStepIsSabbaticalOnly({
        membershipOption: 'regular',
        membershipChoice: 'regular',
        localIcePrivilegesChoice: null,
        paymentIcePrivilegesChoice: 'none',
        skipsIcePrivileges: true,
        isGuestLocal: true,
      }),
    ).toBe(false);
    expect(
      registrationLeagueStepIsSabbaticalOnly({
        membershipOption: 'regular',
        membershipChoice: 'regular',
        localIcePrivilegesChoice: 'league_play',
        paymentIcePrivilegesChoice: 'none',
        skipsIcePrivileges: false,
        isGuestLocal: true,
      }),
    ).toBe(false);
    expect(
      registrationLeagueStepIsSabbaticalOnly({
        membershipOption: 'regular',
        membershipChoice: 'regular',
        localIcePrivilegesChoice: 'none',
        paymentIcePrivilegesChoice: 'none',
        skipsIcePrivileges: false,
        isGuestLocal: true,
      }),
    ).toBe(true);
    expect(
      registrationLeagueStepIsSabbaticalOnly({
        membershipOption: 'regular',
        membershipChoice: 'regular',
        localIcePrivilegesChoice: null,
        paymentIcePrivilegesChoice: 'none',
        skipsIcePrivileges: false,
        isGuestLocal: false,
      }),
    ).toBe(true);
  });

  test('ice privileges are skipped until a new curler reports at least one year', () => {
    expect(experienceSkipsIcePrivilegesStep('none_or_minimal')).toBe(true);
    expect(experienceSkipsIcePrivilegesStep('specified_years')).toBe(true);
    expect(experienceSkipsIcePrivilegesStep('specified_years', 0.5)).toBe(true);
    expect(experienceSkipsIcePrivilegesStep('specified_years', 1)).toBe(false);
    expect(experienceSkipsIcePrivilegesStep('specified_years', 2)).toBe(false);
    expect(experienceSkipsIcePrivilegesStep('known_existing')).toBe(false);
    expect(experienceSkipsIcePrivilegesStep(null)).toBe(false);
    expect(experienceSkipsIcePrivilegesStep(undefined)).toBe(false);
  });

  test('Saturday Instructional is recommended at one year of experience or less', () => {
    expect(shouldRecommendSaturdayInstructional('none_or_minimal')).toBe(true);
    expect(shouldRecommendSaturdayInstructional('specified_years', 0.5)).toBe(true);
    expect(shouldRecommendSaturdayInstructional('specified_years', 1)).toBe(true);
    expect(shouldRecommendSaturdayInstructional('specified_years', 1.5)).toBe(false);
    expect(shouldRecommendSaturdayInstructional('specified_years')).toBe(false);
    expect(shouldRecommendSaturdayInstructional('known_existing', 4)).toBe(false);
  });

  test('membershipNeedsSabbaticalStep is true for sabbatical-only, eligible social, and eligible regular with no ice privileges', () => {
    expect(membershipNeedsSabbaticalStep({ membershipOption: 'none' })).toBe(true);
    expect(
      membershipNeedsSabbaticalStep({ membershipOption: 'social', noMembershipEligible: true }),
    ).toBe(true);
    expect(
      membershipNeedsSabbaticalStep({ membershipOption: 'social', noMembershipEligible: false }),
    ).toBe(false);
    expect(membershipNeedsSabbaticalStep({ membershipOption: 'social' })).toBe(false);
    expect(
      membershipNeedsSabbaticalStep({ membershipOption: 'regular', noMembershipEligible: true }),
    ).toBe(false);
    expect(
      membershipNeedsSabbaticalStep({
        membershipOption: 'regular',
        icePrivilegesChoice: 'none',
        noMembershipEligible: true,
      }),
    ).toBe(true);
    expect(
      membershipNeedsSabbaticalStep({
        membershipOption: 'regular',
        icePrivilegesChoice: 'none',
        noMembershipEligible: false,
      }),
    ).toBe(false);
    expect(
      membershipNeedsSabbaticalStep({
        membershipOption: 'regular',
        icePrivilegesChoice: 'league_play',
        noMembershipEligible: true,
      }),
    ).toBe(false);
    expect(membershipNeedsSabbaticalStep({ membershipOption: 'junior_recreational' })).toBe(false);
  });

  test('membershipSkipsLeaguePlay covers social and Junior Recreational only', () => {
    expect(membershipSkipsLeaguePlay('social')).toBe(true);
    expect(membershipSkipsLeaguePlay('junior_recreational')).toBe(true);
    expect(membershipSkipsLeaguePlay('regular')).toBe(false);
    expect(membershipSkipsLeaguePlay('none')).toBe(false);
    expect(membershipSkipsLeaguePlay('regular_spare_only')).toBe(false);
  });

  test('special-link invites without leagues skip league selection after ice privileges', () => {
    expect(specialLinkSkipsLeagueSelection(false)).toBe(true);
    expect(specialLinkSkipsLeagueSelection(true)).toBe(false);
    expect(specialLinkSkipsLeagueSelection(null)).toBe(false);
    expect(
      registrationSkipsLeagueSelection({ membershipOption: 'regular', allowLeagueRegistration: false }),
    ).toBe(true);
    expect(
      registrationSkipsLeagueSelection({ membershipOption: 'regular', allowLeagueRegistration: true }),
    ).toBe(false);
    expect(
      resolvePostShellResumeStepFromPayment(
        {
          selection: { membershipOption: 'regular_spare_only', experienceType: null },
          icePrivilegesChoice: 'basic_ice',
        },
        { allowLeagueRegistration: false },
      ),
    ).toBe('review');
    expect(
      resolvePostShellResumeStepFromPayment(
        {
          selection: { membershipOption: 'regular', experienceType: 'none_or_minimal' },
          icePrivilegesChoice: 'none',
        },
        { allowLeagueRegistration: false },
      ),
    ).toBe('basic-ice');
  });

  test('guestApiMembershipChoice keeps Junior Recreational instead of coercing to regular', () => {
    expect(guestApiMembershipChoice('junior_recreational')).toBe('junior_recreational');
    expect(guestApiMembershipChoice('social')).toBe('social');
    expect(guestApiMembershipChoice('regular')).toBe('regular');
    expect(guestApiMembershipChoice('none')).toBe('regular');
    expect(guestApiMembershipChoice(null)).toBe('regular');
  });
});
