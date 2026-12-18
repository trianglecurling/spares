import { and, desc, eq, inArray, lt, lte, or, sql } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import type {
  CurlingIcePrivilegesChoiceSqlite,
  CurlingMembershipOptionSqlite,
  CurlingRegistrationStatusSqlite,
  PolicyAcceptanceKindSqlite,
} from '../db/drizzle-schema.js';
import {
  canActorImpersonateTarget,
  listAccountSwitchOptions,
} from '../services/accountAccess.js';
import type { Member } from '../types.js';
import { isAdmin, isServerAdmin, normalizeEmail } from '../utils/auth.js';
import { memberCanManageRegistrations } from '../utils/registrationStaffAccess.js';
import { dateOfBirthValidationMessage, isMemberMinor } from '../utils/memberAge.js';
import { resolvePreferredPronounsForSave } from '../utils/preferredPronouns.js';
import { resolveUsaCurlingCompetitionGenderForSave } from '../utils/usaCurlingCompetitionGender.js';
import {
  nameTagIncludePronounsFromStored,
  nameTagPronounsAreIncludable,
  nameTagStepIsComplete,
  nameTagStepValidationMessage,
  normalizeNameTagName,
  parseNameTagReplacementQuantity,
  resolveNameTagIncludePronounsForSave,
} from '../utils/nameTag.js';
import { formatMemberDisplayName, normalizePersonName } from '../utils/memberName.js';
import { applyMemberGuardianUpdate } from '../services/memberGuardian.js';
import { getCurrentDateStringAsync, getCurrentTimeAsync } from '../utils/time.js';
import { assertNewRegistrationEmailAvailable } from './registrationEmailRecognition.js';
import { timestampToMillis } from './waitlistOfferPreference.js';

export const REQUIRED_REGISTRATION_POLICIES: Array<{
  type: PolicyAcceptanceKindSqlite;
  url: string;
  version: string;
}> = [
  { type: 'code_of_conduct', url: '/go/conduct', version: 'v1' },
  { type: 'maapp', url: '/go/maapp', version: 'v1' },
  { type: 'privacy', url: '/go/privacy', version: 'v1' },
];

export type RegistrationShellStatus = CurlingRegistrationStatusSqlite;

export type RegistrationShellRow = {
  id: number;
  season_id: number;
  session_id: number;
  submitted_by_member_id: number | null;
  curler_member_id: number | null;
  returning_member_answer: number | null;
  registering_for_self: number | null;
  demographics_current_confirmed: number;
  guardian_first_name: string | null;
  guardian_last_name: string | null;
  guardian_email: string | null;
  guardian_phone: string | null;
  ice_privileges_choice: CurlingIcePrivilegesChoiceSqlite;
  membership_option: CurlingMembershipOptionSqlite;
  basic_ice_fallback_interest: number | null;
  tuesday_backup_waitlist_id: number | null;
  name_tag_replacement_quantity: number | null;
  special_link_id: number | null;
  status: RegistrationShellStatus;
  shell_completed_at: string | Date | null;
  cancelled_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
};

export type { MemberDemographicsInput } from '../services/memberDemographics.js';
import {
  type MemberDemographicsInput,
  applyMemberDemographicsUpdate,
  MemberDemographicsUpdateError,
  MemberDemographicsValidationError,
  normalizeMemberDateOfBirth,
  validateMemberDemographics,
} from '../services/memberDemographics.js';

export type GuardianInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
};

type MemberSummary = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  mailingAddress: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  preferredPronouns: string | null;
  usaCurlingCompetitionGender: string | null;
  nameTagName: string | null;
  nameTagIncludePronouns: boolean | null;
  guardianFirstName: string | null;
  guardianLastName: string | null;
  guardianEmail: string | null;
  guardianPhone: string | null;
};

function normalizeDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const raw = String(value);
  return raw.includes('T') ? raw.slice(0, 10) : raw;
}

function normalizeDateTime(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function memberName(input: Pick<MemberDemographicsInput, 'firstName' | 'lastName'>): string {
  return formatMemberDisplayName(input.firstName, input.lastName);
}

function assertNonEmpty(value: string, field: string): void {
  if (!value.trim()) {
    throw new RegistrationShellValidationError({ [field]: 'This field is required.' });
  }
}

function assertValidEmail(value: string, field = 'email'): void {
  assertNonEmpty(value, field);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
    throw new RegistrationShellValidationError({ [field]: 'Enter a valid email address.' });
  }
}

function assertValidDateOfBirth(value: string): void {
  assertNonEmpty(value, 'dateOfBirth');
  const message = dateOfBirthValidationMessage(value);
  if (message) {
    throw new RegistrationShellValidationError({ dateOfBirth: message });
  }
}

export class RegistrationShellValidationError extends Error {
  constructor(public details: Record<string, string>) {
    super('Registration shell validation failed');
  }
}

/** Thrown when a signed-in member already has a registration that is not finished or canceled. */
export class RegistrationInProgressError extends Error {
  constructor() {
    super('Registration already in progress');
  }
}

import {
  DRAFT_REGISTRATION_STATUSES,
  SUBMITTED_CURLER_REGISTRATION_STATUSES,
  hasBlockingInProgressDraft,
  isSelfServiceResumeDraft,
} from './registrationDraftProgress.js';

export function validateDemographics(
  input: Partial<MemberDemographicsInput> & Pick<MemberDemographicsInput, 'firstName' | 'lastName' | 'email' | 'phone' | 'mailingAddress'>,
  resolvedDateOfBirth: string | null = null,
): void {
  try {
    validateMemberDemographics(
      {
        firstName: input.firstName,
        lastName: input.lastName,
        dateOfBirth: input.dateOfBirth?.trim() ?? '',
        email: input.email,
        phone: input.phone,
        mailingAddress: input.mailingAddress,
        emergencyContactName: input.emergencyContactName?.trim() ?? '',
        emergencyContactPhone: input.emergencyContactPhone?.trim() ?? '',
        preferredPronouns: input.preferredPronouns?.trim() ?? '',
        usaCurlingCompetitionGender: input.usaCurlingCompetitionGender?.trim() ?? '',
      },
      {
        skipEmergencyContactForMinor: isMemberMinor(resolvedDateOfBirth),
        requireDateOfBirth: false,
      },
    );
  } catch (error) {
    if (error instanceof MemberDemographicsValidationError) {
      throw new RegistrationShellValidationError(error.details);
    }
    throw error;
  }
}

export function curlerDemographicsAreComplete(
  input: Partial<MemberDemographicsInput> & { email: string },
  resolvedDateOfBirth: string | null = null,
): boolean {
  try {
    validateDemographics(
      {
        firstName: input.firstName?.trim() ?? '',
        lastName: input.lastName?.trim() ?? '',
        email: input.email,
        phone: input.phone?.trim() ?? '',
        mailingAddress: input.mailingAddress?.trim() ?? '',
        emergencyContactName: input.emergencyContactName?.trim() ?? '',
        emergencyContactPhone: input.emergencyContactPhone?.trim() ?? '',
        preferredPronouns: input.preferredPronouns?.trim() ?? '',
        usaCurlingCompetitionGender: input.usaCurlingCompetitionGender?.trim() ?? '',
      },
      resolvedDateOfBirth,
    );
    return true;
  } catch {
    return false;
  }
}

export function validateGuardian(input: GuardianInput): void {
  assertNonEmpty(input.firstName, 'firstName');
  assertNonEmpty(input.lastName, 'lastName');
  assertValidEmail(input.email);
  assertNonEmpty(input.phone, 'phone');
}

export function isMinorOnRegistrationDate(dateOfBirth: string | null): boolean {
  return isMemberMinor(dateOfBirth);
}

export function mapRegistration(row: any): RegistrationShellRow {
  return {
    id: row.id,
    season_id: row.season_id,
    session_id: row.session_id,
    submitted_by_member_id: row.submitted_by_member_id ?? null,
    curler_member_id: row.curler_member_id ?? null,
    returning_member_answer: row.returning_member_answer ?? null,
    registering_for_self: row.registering_for_self ?? null,
    demographics_current_confirmed: row.demographics_current_confirmed ?? 0,
    guardian_first_name: row.guardian_first_name ?? null,
    guardian_last_name: row.guardian_last_name ?? null,
    guardian_email: row.guardian_email ?? null,
    guardian_phone: row.guardian_phone ?? null,
    ice_privileges_choice: (row.ice_privileges_choice ?? 'none') as CurlingIcePrivilegesChoiceSqlite,
    membership_option: (row.membership_option ?? 'none') as CurlingMembershipOptionSqlite,
    basic_ice_fallback_interest: row.basic_ice_fallback_interest ?? null,
    tuesday_backup_waitlist_id: row.tuesday_backup_waitlist_id ?? null,
    name_tag_replacement_quantity: parseNameTagReplacementQuantity(row.name_tag_replacement_quantity),
    special_link_id: row.special_link_id ?? null,
    status: row.status,
    shell_completed_at: normalizeDateTime(row.shell_completed_at),
    cancelled_at: normalizeDateTime(row.cancelled_at),
    created_at: normalizeDateTime(row.created_at) ?? '',
    updated_at: normalizeDateTime(row.updated_at) ?? '',
  };
}

export function mapMemberSummary(row: any): MemberSummary {
  return {
    id: row.id,
    name: row.name,
    email: row.email ?? null,
    phone: row.phone ?? null,
    firstName: row.first_name ?? null,
    lastName: row.last_name ?? null,
    dateOfBirth: normalizeDate(row.date_of_birth),
    mailingAddress: row.mailing_address ?? null,
    emergencyContactName: row.emergency_contact_name ?? null,
    emergencyContactPhone: row.emergency_contact_phone ?? null,
    preferredPronouns: row.preferred_pronouns ?? null,
    usaCurlingCompetitionGender: row.usa_curling_competition_gender ?? null,
    nameTagName: row.name_tag_name ?? null,
    nameTagIncludePronouns: nameTagIncludePronounsFromStored(row.name_tag_include_pronouns),
    guardianFirstName: row.guardian_first_name ?? null,
    guardianLastName: row.guardian_last_name ?? null,
    guardianEmail: row.guardian_email ?? null,
    guardianPhone: row.guardian_phone ?? null,
  };
}

/** Human-readable label for the session that started immediately before {@code sessionId} (club-wide, by session start dates). */
export async function getImmediatelyPriorRegistrationSessionDisplayName(sessionId: number): Promise<string | null> {
  const { db, schema } = getDrizzleDb();
  const [session] = await db
    .select()
    .from(schema.curlingSessions)
    .where(eq(schema.curlingSessions.id, sessionId))
    .limit(1);
  if (!session) return null;

  const rows = await db
    .select({ sessionName: schema.curlingSessions.name })
    .from(schema.curlingSessions)
    .where(lt(schema.curlingSessions.start_date, session.start_date))
    .orderBy(desc(schema.curlingSessions.start_date))
    .limit(1);

  const prior = rows[0];
  return prior?.sessionName?.trim() ? prior.sessionName : null;
}

export async function getScheduleRegistrationWindow(seasonId: number, sessionId: number) {
  const { db, schema } = getDrizzleDb();
  const [season] = await db.select().from(schema.curlingSeasons).where(eq(schema.curlingSeasons.id, seasonId)).limit(1);
  const [session] = await db.select().from(schema.curlingSessions).where(eq(schema.curlingSessions.id, sessionId)).limit(1);
  if (!season || !session) return null;

  const now = await getCurrentTimeAsync();
  const [transition] = await db
    .select()
    .from(schema.registrationStateTransitions)
    .where(
      and(
        eq(schema.registrationStateTransitions.season_id, seasonId),
        eq(schema.registrationStateTransitions.session_id, sessionId),
        lte(schema.registrationStateTransitions.effective_at, now as any)
      )
    )
    .orderBy(desc(schema.registrationStateTransitions.effective_at))
    .limit(1);

  return {
    state: (transition?.state ?? 'closed') as 'closed' | 'priority' | 'open',
    season: {
      id: season.id,
      name: season.name,
      startDate: normalizeDate(season.start_date),
      endDate: normalizeDate(season.end_date),
    },
    session: {
      id: session.id,
      seasonId: session.season_id,
      name: session.name,
      startDate: normalizeDate(session.start_date),
      endDate: normalizeDate(session.end_date),
    },
  };
}

export async function getEffectiveRegistrationWindow(
  seasonId: number,
  sessionId: number,
  options?: { earlyAccessUnlocked?: boolean; specialLinkToken?: string; specialLinkId?: number | null },
) {
  const window = await getScheduleRegistrationWindow(seasonId, sessionId);
  if (!window) return null;
  const { applyEarlyAccessOverlayToWindowState } = await import('./registrationEarlyAccess.js');
  const {
    applySpecialLinkOverlayToWindowState,
    resolveSpecialLinkConstraints,
    specialLinkTokenFromRequest,
  } = await import('./registrationSpecialLinks.js');
  const constraints = await resolveSpecialLinkConstraints({
    specialLinkId: options?.specialLinkId,
    token: options?.specialLinkToken ?? specialLinkTokenFromRequest(),
    seasonId,
    sessionId,
  });
  const withEarlyAccess = await applyEarlyAccessOverlayToWindowState(window.state, {
    unlocked: options?.earlyAccessUnlocked,
  });
  return {
    ...window,
    state: applySpecialLinkOverlayToWindowState(withEarlyAccess, constraints, { seasonId, sessionId }),
  };
}

export type DefaultRegistrationWindowSessionCandidate = {
  id: number;
  seasonId: number;
  startDate: string | null;
  endDate: string | null;
};

export type DefaultRegistrationWindowTransitionCandidate = {
  seasonId: number;
  sessionId: number;
  state: 'closed' | 'priority' | 'open';
  effectiveAtMs: number;
};

function compareSessionsAscending(
  left: DefaultRegistrationWindowSessionCandidate,
  right: DefaultRegistrationWindowSessionCandidate,
): number {
  const leftDate = left.startDate ?? '';
  const rightDate = right.startDate ?? '';
  if (leftDate !== rightDate) return leftDate < rightDate ? -1 : 1;
  return left.id - right.id;
}

export function pickDefaultRegistrationWindowIds(input: {
  sessions: DefaultRegistrationWindowSessionCandidate[];
  transitions: DefaultRegistrationWindowTransitionCandidate[];
  nowMs: number;
  today: string;
  preferUpcomingForEarlyAccess?: boolean;
}): { seasonId: number; sessionId: number } | null {
  const orderedSessions = [...input.sessions].sort(compareSessionsAscending);
  if (orderedSessions.length === 0 && input.transitions.length === 0) return null;

  const sortedTransitions = [...input.transitions].sort((left, right) => {
    if (left.effectiveAtMs !== right.effectiveAtMs) return right.effectiveAtMs - left.effectiveAtMs;
    return right.sessionId - left.sessionId;
  });
  const latestTransition = sortedTransitions[0] ?? null;

  if (!input.preferUpcomingForEarlyAccess) {
    if (latestTransition) {
      return { seasonId: latestTransition.seasonId, sessionId: latestTransition.sessionId };
    }
    const latestSession = orderedSessions.at(-1);
    return latestSession ? { seasonId: latestSession.seasonId, sessionId: latestSession.id } : null;
  }

  if (!latestTransition) {
    const nextUpcoming =
      orderedSessions.find((session) => session.startDate != null && session.startDate > input.today) ??
      orderedSessions.at(-1);
    return nextUpcoming ? { seasonId: nextUpcoming.seasonId, sessionId: nextUpcoming.id } : null;
  }

  const sessionTransitions = input.transitions.filter(
    (transition) => transition.sessionId === latestTransition.sessionId,
  );
  const effectiveTransitions = sessionTransitions
    .filter((transition) => transition.effectiveAtMs <= input.nowMs)
    .sort((left, right) => left.effectiveAtMs - right.effectiveAtMs);
  const currentState = effectiveTransitions.at(-1)?.state ?? 'closed';
  const hasFutureOpenTransition = sessionTransitions.some(
    (transition) =>
      transition.effectiveAtMs > input.nowMs &&
      (transition.state === 'priority' || transition.state === 'open'),
  );
  const alreadyOpenedAndClosed =
    currentState === 'closed' &&
    effectiveTransitions.some((transition) => transition.state === 'priority' || transition.state === 'open');
  const latestSession = orderedSessions.find((session) => session.id === latestTransition.sessionId) ?? null;
  const latestSessionAlreadyStarted =
    latestSession?.startDate != null && latestSession.startDate <= input.today;

  if (
    currentState === 'closed' &&
    !hasFutureOpenTransition &&
    (alreadyOpenedAndClosed || latestSessionAlreadyStarted)
  ) {
    const laterSessions = orderedSessions.filter((session) => {
      if (session.id === latestTransition.sessionId) return false;
      if (latestSession?.startDate && session.startDate) {
        return session.startDate > latestSession.startDate;
      }
      return session.startDate != null && session.startDate > input.today;
    });
    const nextUpcoming =
      laterSessions.find((session) =>
        session.endDate != null
          ? session.endDate >= input.today
          : session.startDate != null && session.startDate > input.today,
      ) ?? laterSessions[0];
    if (nextUpcoming) {
      return { seasonId: nextUpcoming.seasonId, sessionId: nextUpcoming.id };
    }
  }

  return { seasonId: latestTransition.seasonId, sessionId: latestTransition.sessionId };
}

async function resolveDefaultRegistrationWindowIds(options?: {
  preferUpcomingForEarlyAccess?: boolean;
}): Promise<{ seasonId: number; sessionId: number } | null> {
  const { db, schema } = getDrizzleDb();
  const [transitionRows, sessionRows, now, today] = await Promise.all([
    db
      .select({
        seasonId: schema.registrationStateTransitions.season_id,
        sessionId: schema.registrationStateTransitions.session_id,
        state: schema.registrationStateTransitions.state,
        effectiveAt: schema.registrationStateTransitions.effective_at,
      })
      .from(schema.registrationStateTransitions),
    db
      .select({
        id: schema.curlingSessions.id,
        seasonId: schema.curlingSessions.season_id,
        startDate: schema.curlingSessions.start_date,
        endDate: schema.curlingSessions.end_date,
      })
      .from(schema.curlingSessions),
    getCurrentTimeAsync(),
    getCurrentDateStringAsync(),
  ]);

  const transitions: DefaultRegistrationWindowTransitionCandidate[] = transitionRows.flatMap((row) => {
    const effectiveAtMs = timestampToMillis(row.effectiveAt as Date | string);
    if (effectiveAtMs == null) return [];
    return [
      {
        seasonId: row.seasonId,
        sessionId: row.sessionId,
        state: row.state as 'closed' | 'priority' | 'open',
        effectiveAtMs,
      },
    ];
  });
  const sessions: DefaultRegistrationWindowSessionCandidate[] = sessionRows.map((row) => ({
    id: row.id,
    seasonId: row.seasonId,
    startDate: normalizeDate(row.startDate),
    endDate: normalizeDate(row.endDate),
  }));

  return pickDefaultRegistrationWindowIds({
    sessions,
    transitions,
    nowMs: now.getTime(),
    today,
    preferUpcomingForEarlyAccess: options?.preferUpcomingForEarlyAccess,
  });
}

export async function getDefaultScheduleRegistrationWindow(options?: {
  preferUpcomingForEarlyAccess?: boolean;
}) {
  const ids = await resolveDefaultRegistrationWindowIds(options);
  if (!ids) return null;
  return getScheduleRegistrationWindow(ids.seasonId, ids.sessionId);
}

export async function getDefaultRegistrationWindow(options?: {
  earlyAccessUnlocked?: boolean;
  specialLinkToken?: string;
}) {
  const { getUsableSpecialLinkByToken, specialLinkTokenFromRequest } = await import('./registrationSpecialLinks.js');
  const token = options?.specialLinkToken ?? specialLinkTokenFromRequest();
  const specialLink = await getUsableSpecialLinkByToken(token);
  if (specialLink) {
    return getEffectiveRegistrationWindow(specialLink.season_id, specialLink.session_id, {
      earlyAccessUnlocked: options?.earlyAccessUnlocked,
      specialLinkToken: token ?? undefined,
      specialLinkId: specialLink.id,
    });
  }
  const { isEarlyAccessUnlockedInRequest, isRegistrationEarlyAccessActive } = await import('./registrationEarlyAccess.js');
  const earlyAccessUnlocked = options?.earlyAccessUnlocked ?? isEarlyAccessUnlockedInRequest();
  const preferUpcomingForEarlyAccess = earlyAccessUnlocked && (await isRegistrationEarlyAccessActive());
  const ids = await resolveDefaultRegistrationWindowIds({ preferUpcomingForEarlyAccess });
  if (!ids) return null;
  return getEffectiveRegistrationWindow(ids.seasonId, ids.sessionId, {
    ...options,
    earlyAccessUnlocked,
  });
}

export async function assertRegistrationOpen(
  seasonId: number,
  sessionId: number,
  options?: { earlyAccessUnlocked?: boolean; specialLinkToken?: string; specialLinkId?: number | null },
): Promise<void> {
  const window = await getEffectiveRegistrationWindow(seasonId, sessionId, options);
  if (!window) throw new RegistrationShellValidationError({ sessionId: 'Registration session was not found.' });
  if (window.state !== 'priority' && window.state !== 'open') {
    throw new RegistrationShellValidationError({ registration: 'Registration is not open.' });
  }
}

export async function findActiveRegistrationForSubmitter(
  submittedByMemberId: number,
  windowScope?: { seasonId: number; sessionId: number },
): Promise<RegistrationShellRow | null> {
  const { db, schema } = getDrizzleDb();
  const conditions = [
    eq(schema.curlingRegistrations.submitted_by_member_id, submittedByMemberId),
    inArray(schema.curlingRegistrations.status, [...DRAFT_REGISTRATION_STATUSES]),
  ];
  if (windowScope) {
    conditions.push(eq(schema.curlingRegistrations.season_id, windowScope.seasonId));
    conditions.push(eq(schema.curlingRegistrations.session_id, windowScope.sessionId));
  }
  const rows = await db
    .select()
    .from(schema.curlingRegistrations)
    .where(and(...conditions))
    .orderBy(desc(schema.curlingRegistrations.updated_at));
  for (const row of rows) {
    const mapped = mapRegistration(row);
    const canImpersonate =
      mapped.curler_member_id != null && mapped.curler_member_id !== submittedByMemberId
        ? await canActorImpersonateTarget(submittedByMemberId, mapped.curler_member_id)
        : false;
    if (
      isSelfServiceResumeDraft({
        submittedByMemberId,
        curlerMemberId: mapped.curler_member_id,
        registeringForSelf: mapped.registering_for_self,
        submitterCanImpersonateCurler: canImpersonate,
      })
    ) {
      return mapped;
    }
  }
  return null;
}

export async function findCompletedSelfRegistrationForWindow(
  actorMemberId: number,
  seasonId: number,
  sessionId: number,
): Promise<RegistrationShellRow | null> {
  const { db, schema } = getDrizzleDb();
  const rows = await db
    .select()
    .from(schema.curlingRegistrations)
    .where(
      and(
        eq(schema.curlingRegistrations.season_id, seasonId),
        eq(schema.curlingRegistrations.session_id, sessionId),
        eq(schema.curlingRegistrations.curler_member_id, actorMemberId),
        sql`${schema.curlingRegistrations.submitted_at} IS NOT NULL`,
        inArray(schema.curlingRegistrations.status, [...SUBMITTED_CURLER_REGISTRATION_STATUSES]),
      ),
    )
    .orderBy(desc(schema.curlingRegistrations.updated_at))
    .limit(1);
  return rows[0] ? mapRegistration(rows[0]) : null;
}

async function findSubmittedCurlerRegistration(
  seasonId: number,
  sessionId: number,
  curlerMemberId: number,
): Promise<RegistrationShellRow | null> {
  const { db, schema } = getDrizzleDb();
  const rows = await db
    .select()
    .from(schema.curlingRegistrations)
    .where(
      and(
        eq(schema.curlingRegistrations.season_id, seasonId),
        eq(schema.curlingRegistrations.session_id, sessionId),
        eq(schema.curlingRegistrations.curler_member_id, curlerMemberId),
        sql`${schema.curlingRegistrations.submitted_at} IS NOT NULL`,
        inArray(schema.curlingRegistrations.status, [...SUBMITTED_CURLER_REGISTRATION_STATUSES]),
      ),
    )
    .orderBy(desc(schema.curlingRegistrations.updated_at))
    .limit(1);
  return rows[0] ? mapRegistration(rows[0]) : null;
}

async function assertCurlerNotAlreadyRegistered(
  registration: RegistrationShellRow,
  curlerMemberId: number,
): Promise<void> {
  const existing = await findSubmittedCurlerRegistration(
    registration.season_id,
    registration.session_id,
    curlerMemberId,
  );
  if (existing) {
    throw new RegistrationShellValidationError({
      curler: 'This curler already has a submitted registration for this session.',
    });
  }
}

export async function abandonRegistrationDraft(registrationId: number, actor: Member): Promise<void> {
  const registration = await getRegistrationById(registrationId);
  if (!registration) {
    throw new RegistrationShellValidationError({ registration: 'Registration was not found.' });
  }
  if (!(await canViewOrEditRegistration(actor, registration))) {
    throw new RegistrationShellValidationError({ registration: 'You do not have access to this registration.' });
  }
  if (registration.status === 'confirmed' || registration.status === 'cancelled') {
    throw new RegistrationShellValidationError({ registration: 'This registration cannot be restarted.' });
  }
  const { db, schema } = getDrizzleDb();
  await db
    .update(schema.curlingRegistrations)
    .set({
      status: 'cancelled',
      cancelled_at: new Date() as any,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(schema.curlingRegistrations.id, registrationId));
}

export async function insertEmptyGuestRegistrationDraft(input: {
  seasonId: number;
  sessionId: number;
  earlyAccessUnlocked?: boolean;
}): Promise<RegistrationShellRow> {
  const specialLinkId = await resolveDraftSpecialLinkId(input.seasonId, input.sessionId);
  await assertRegistrationOpen(input.seasonId, input.sessionId, {
    earlyAccessUnlocked: input.earlyAccessUnlocked,
    specialLinkId,
  });
  const { db, schema } = getDrizzleDb();
  const [row] = await db
    .insert(schema.curlingRegistrations)
    .values({
      season_id: input.seasonId,
      session_id: input.sessionId,
      returning_member_answer: 0,
      special_link_id: specialLinkId,
      status: 'identity_incomplete',
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .returning();
  return mapRegistration(row);
}

export async function createDraft(input: {
  seasonId: number;
  sessionId: number;
  returningMember: boolean;
  submittedByMemberId: number;
  earlyAccessUnlocked?: boolean;
}): Promise<RegistrationShellRow> {
  const specialLinkId = await resolveDraftSpecialLinkId(input.seasonId, input.sessionId);
  await assertRegistrationOpen(input.seasonId, input.sessionId, {
    earlyAccessUnlocked: input.earlyAccessUnlocked,
    specialLinkId,
  });
  const existing = await findActiveRegistrationForSubmitter(input.submittedByMemberId, {
    seasonId: input.seasonId,
    sessionId: input.sessionId,
  });
  if (existing && specialLinkId != null && existing.special_link_id === specialLinkId) {
    return existing;
  }
  if (hasBlockingInProgressDraft(existing)) {
    throw new RegistrationInProgressError();
  }
  const { db, schema } = getDrizzleDb();
  const [row] = await db
    .insert(schema.curlingRegistrations)
    .values({
      season_id: input.seasonId,
      session_id: input.sessionId,
      submitted_by_member_id: input.submittedByMemberId,
      returning_member_answer: input.returningMember ? 1 : 0,
      special_link_id: specialLinkId,
      status: 'identity_incomplete',
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .returning();
  return mapRegistration(row);
}

async function resolveDraftSpecialLinkId(seasonId: number, sessionId: number): Promise<number | null> {
  const { resolveSpecialLinkConstraints } = await import('./registrationSpecialLinks.js');
  const constraints = await resolveSpecialLinkConstraints({ seasonId, sessionId });
  return constraints?.id ?? null;
}

async function specialLinkSummaryForRegistration(registration: RegistrationShellRow) {
  const { resolveSpecialLinkConstraints } = await import('./registrationSpecialLinks.js');
  const constraints = await resolveSpecialLinkConstraints({
    specialLinkId: registration.special_link_id,
    seasonId: registration.season_id,
    sessionId: registration.session_id,
  });
  if (!constraints) return null;
  return {
    email: constraints.email,
    allowLeagueRegistration: constraints.allowLeagueRegistration,
    allowedLeagueIds: constraints.allowedLeagueIds,
  };
}

async function assertSpecialLinkCurlerEmail(
  registration: RegistrationShellRow,
  email: string | null | undefined,
): Promise<void> {
  const { assertSpecialLinkEmail, resolveSpecialLinkConstraints } = await import('./registrationSpecialLinks.js');
  const constraints = await resolveSpecialLinkConstraints({
    specialLinkId: registration.special_link_id,
    seasonId: registration.season_id,
    sessionId: registration.session_id,
  });
  assertSpecialLinkEmail(constraints, email);
}

export async function getRegistrationById(id: number): Promise<RegistrationShellRow | null> {
  const { db, schema } = getDrizzleDb();
  const [row] = await db.select().from(schema.curlingRegistrations).where(eq(schema.curlingRegistrations.id, id)).limit(1);
  return row ? mapRegistration(row) : null;
}

export async function getRegistrationShellPayload(id: number) {
  const registration = await getRegistrationById(id);
  if (!registration) return null;
  const { db, schema } = getDrizzleDb();
  const [submitter] = registration.submitted_by_member_id
    ? await db.select().from(schema.members).where(eq(schema.members.id, registration.submitted_by_member_id)).limit(1)
    : [];
  const [curler] = registration.curler_member_id
    ? await db.select().from(schema.members).where(eq(schema.members.id, registration.curler_member_id)).limit(1)
    : [];
  const policies = await db
    .select()
    .from(schema.registrationPolicyAcceptances)
    .where(eq(schema.registrationPolicyAcceptances.registration_id, id));

  let curlerSummary = curler ? mapMemberSummary(curler) : null;
  const policyTypes = new Set(policies.map((p) => p.policy_type));
  const policiesComplete = REQUIRED_REGISTRATION_POLICIES.every((policy) => policyTypes.has(policy.type));
  const isMinor = isMinorOnRegistrationDate(curlerSummary?.dateOfBirth ?? null);

  if (curlerSummary && isMinor) {
    let guardianFirstName = curlerSummary.guardianFirstName?.trim() || null;
    let guardianLastName = curlerSummary.guardianLastName?.trim() || null;
    let guardianEmail = curlerSummary.guardianEmail?.trim() || null;
    let guardianPhone = curlerSummary.guardianPhone?.trim() || null;

    if (!guardianFirstName || !guardianLastName || !guardianEmail || !guardianPhone) {
      const priorRows = await db
        .select({
          guardian_first_name: schema.curlingRegistrations.guardian_first_name,
          guardian_last_name: schema.curlingRegistrations.guardian_last_name,
          guardian_email: schema.curlingRegistrations.guardian_email,
          guardian_phone: schema.curlingRegistrations.guardian_phone,
        })
        .from(schema.curlingRegistrations)
        .where(
          and(
            eq(schema.curlingRegistrations.curler_member_id, curlerSummary.id),
            sql`${schema.curlingRegistrations.id} != ${id}`,
            or(
              sql`${schema.curlingRegistrations.guardian_first_name} IS NOT NULL`,
              sql`${schema.curlingRegistrations.guardian_last_name} IS NOT NULL`,
              sql`${schema.curlingRegistrations.guardian_email} IS NOT NULL`,
              sql`${schema.curlingRegistrations.guardian_phone} IS NOT NULL`,
            ),
          ),
        )
        .orderBy(desc(schema.curlingRegistrations.updated_at), desc(schema.curlingRegistrations.id))
        .limit(1);
      const prior = priorRows[0];
      if (prior) {
        const priorEmail = prior.guardian_email?.trim() || null;
        const emailCompatible =
          !guardianEmail || !priorEmail || guardianEmail.toLowerCase() === priorEmail.toLowerCase();
        if (emailCompatible) {
          guardianFirstName = guardianFirstName || prior.guardian_first_name?.trim() || null;
          guardianLastName = guardianLastName || prior.guardian_last_name?.trim() || null;
          guardianEmail = guardianEmail || priorEmail;
          guardianPhone = guardianPhone || prior.guardian_phone?.trim() || null;
        }
      }
    }

    if (guardianEmail && (!guardianFirstName || !guardianLastName || !guardianPhone)) {
      const matchingMembers = await db
        .select({
          id: schema.members.id,
          first_name: schema.members.first_name,
          last_name: schema.members.last_name,
          phone: schema.members.phone,
          date_of_birth: schema.members.date_of_birth,
        })
        .from(schema.members)
        .where(
          and(
            sql`lower(trim(${schema.members.email})) = ${normalizeEmail(guardianEmail)}`,
            sql`${schema.members.id} != ${curlerSummary.id}`,
          ),
        );
      const adultMatch = matchingMembers.find(
        (candidate) => !isMinorOnRegistrationDate(normalizeDate(candidate.date_of_birth)),
      );
      if (adultMatch) {
        guardianFirstName = guardianFirstName || adultMatch.first_name?.trim() || null;
        guardianLastName = guardianLastName || adultMatch.last_name?.trim() || null;
        guardianPhone = guardianPhone || adultMatch.phone?.trim() || null;
      }
    }

    curlerSummary = {
      ...curlerSummary,
      guardianFirstName,
      guardianLastName,
      guardianEmail,
      guardianPhone,
    };
  }

  return {
    registration,
    submitter: submitter ? mapMemberSummary(submitter) : null,
    curler: curlerSummary,
    policies: REQUIRED_REGISTRATION_POLICIES.map((policy) => ({
      ...policy,
      accepted: policyTypes.has(policy.type),
    })),
    policiesComplete,
    isMinor,
    specialLink: await specialLinkSummaryForRegistration(registration),
  };
}

export async function canViewOrEditRegistration(actor: Member | undefined, registration: RegistrationShellRow): Promise<boolean> {
  if (!actor) return false;
  if (memberCanManageRegistrations(actor)) return true;
  if (isAdmin(actor) || isServerAdmin(actor)) return true;
  if (registration.submitted_by_member_id === actor.id || registration.curler_member_id === actor.id) return true;
  if (registration.curler_member_id) {
    return canActorImpersonateTarget(actor.id, registration.curler_member_id);
  }
  return false;
}

export async function listEligibleReturningProfiles(
  actorMemberId: number,
  seasonId?: number,
  sessionId?: number,
) {
  const options = await listAccountSwitchOptions(actorMemberId);
  const ids = options.map((option) => option.id);
  if (ids.length === 0) return [];
  const { db, schema } = getDrizzleDb();
  const rows = await db.select().from(schema.members).where(inArray(schema.members.id, ids));
  let eligible = rows.map(mapMemberSummary);
  if (seasonId != null && sessionId != null) {
    const blocked = new Set<number>();
    for (const id of ids) {
      const submitted = await findSubmittedCurlerRegistration(seasonId, sessionId, id);
      if (submitted) blocked.add(id);
    }
    eligible = eligible.filter((profile) => !blocked.has(profile.id));
  }
  return eligible;
}

export async function attachReturningCurler(input: {
  registrationId: number;
  actorMemberId: number;
  curlerMemberId: number;
}): Promise<RegistrationShellRow> {
  if (!(await canActorImpersonateTarget(input.actorMemberId, input.curlerMemberId))) {
    throw new RegistrationShellValidationError({ curlerMemberId: 'You do not have access to register this curler.' });
  }
  const current = await getRegistrationById(input.registrationId);
  if (!current) {
    throw new RegistrationShellValidationError({ registration: 'Registration was not found.' });
  }
  const { db, schema } = getDrizzleDb();
  const [curlerRow] = await db
    .select({ email: schema.members.email })
    .from(schema.members)
    .where(eq(schema.members.id, input.curlerMemberId))
    .limit(1);
  await assertSpecialLinkCurlerEmail(current, curlerRow?.email ?? null);
  await assertCurlerNotAlreadyRegistered(current, input.curlerMemberId);
  const existing = await findReusableDraft(input.registrationId, input.curlerMemberId);
  const targetId = existing?.id ?? input.registrationId;
  const [row] = await db
    .update(schema.curlingRegistrations)
    .set({
      submitted_by_member_id: input.actorMemberId,
      curler_member_id: input.curlerMemberId,
      returning_member_answer: 1,
      registering_for_self: input.actorMemberId === input.curlerMemberId ? 1 : 0,
      status: 'policies_incomplete',
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(schema.curlingRegistrations.id, targetId))
    .returning();
  return mapRegistration(row);
}

async function findReusableDraft(registrationId: number, curlerMemberId: number): Promise<RegistrationShellRow | null> {
  const current = await getRegistrationById(registrationId);
  if (!current) return null;
  const { db, schema } = getDrizzleDb();
  const rows = await db
    .select()
    .from(schema.curlingRegistrations)
    .where(
      and(
        eq(schema.curlingRegistrations.season_id, current.season_id),
        eq(schema.curlingRegistrations.session_id, current.session_id),
        eq(schema.curlingRegistrations.curler_member_id, curlerMemberId),
        or(
          eq(schema.curlingRegistrations.status, 'identity_incomplete'),
          eq(schema.curlingRegistrations.status, 'policies_incomplete'),
          eq(schema.curlingRegistrations.status, 'demographics_incomplete'),
          eq(schema.curlingRegistrations.status, 'shell_complete')
        )
      )
    )
    .orderBy(desc(schema.curlingRegistrations.updated_at))
    .limit(1);
  return rows[0] && rows[0].id !== registrationId ? mapRegistration(rows[0]) : null;
}

export async function createMemberForRegistration(input: Partial<MemberDemographicsInput> & { email: string }): Promise<MemberSummary> {
  assertValidEmail(input.email);
  const normalizedEmail = normalizeEmail(input.email);
  const firstName = normalizePersonName(input.firstName) || 'New';
  const lastName = normalizePersonName(input.lastName) || 'Curler';
  if (input.dateOfBirth) assertValidDateOfBirth(input.dateOfBirth);

  const { db, schema } = getDrizzleDb();
  const values = {
    name: memberName({ firstName, lastName }),
    email: normalizedEmail,
    phone: input.phone?.trim() || null,
    first_name: firstName,
    last_name: lastName,
    date_of_birth: input.dateOfBirth || null,
    mailing_address: input.mailingAddress?.trim() || null,
    emergency_contact_name: input.emergencyContactName?.trim() || null,
    emergency_contact_phone: input.emergencyContactPhone?.trim() || null,
    preferred_pronouns: resolvePreferredPronounsForSave(input.preferredPronouns),
    usa_curling_competition_gender: resolveUsaCurlingCompetitionGenderForSave(input.usaCurlingCompetitionGender),
    opted_in_sms: 0,
    email_subscribed: 1,
    email_visible: 0,
    phone_visible: 0,
    updated_at: sql`CURRENT_TIMESTAMP`,
  };
  const [row] = await db.insert(schema.members).values(values as any).returning();
  return mapMemberSummary(row);
}

export async function attachNewCurler(input: {
  registrationId: number;
  actorMemberId?: number;
  registeringForSelf: boolean;
  submitter?: Partial<MemberDemographicsInput> & { email: string };
  curler: Partial<MemberDemographicsInput> & { email: string };
  useSubmitterEmailForCurler?: boolean;
}): Promise<{ registration: RegistrationShellRow; submitter: MemberSummary; curler: MemberSummary }> {
  const { db, schema } = getDrizzleDb();
  const registration = await getRegistrationById(input.registrationId);
  if (!registration) {
    throw new RegistrationShellValidationError({ registration: 'Registration was not found.' });
  }
  const actorRow = input.actorMemberId
    ? (await db.select().from(schema.members).where(eq(schema.members.id, input.actorMemberId)).limit(1))[0]
    : null;
  const actorEmail = actorRow?.email ?? null;
  const pendingSubmitterEmail = input.actorMemberId ? null : (input.submitter ?? input.curler).email;

  if (pendingSubmitterEmail) {
    await assertNewRegistrationEmailAvailable({
      candidateEmail: pendingSubmitterEmail,
      actorMemberId: null,
    });
  }

  const resolvedCurlerEmail = input.useSubmitterEmailForCurler
    ? actorEmail ?? pendingSubmitterEmail ?? input.curler.email
    : input.curler.email;
  await assertSpecialLinkCurlerEmail(registration, resolvedCurlerEmail);

  if (!input.registeringForSelf) {
    await assertNewRegistrationEmailAvailable({
      candidateEmail: resolvedCurlerEmail,
      actorMemberId: input.actorMemberId ?? null,
      actorEmail: actorEmail ?? pendingSubmitterEmail,
    });
  }

  const submitter = actorRow
    ? mapMemberSummary(actorRow)
    : await createMemberForRegistration(input.submitter ?? input.curler);

  const curler = input.registeringForSelf
    ? submitter
    : await createMemberForRegistration({
        ...input.curler,
        email: resolvedCurlerEmail,
      });

  if (input.registeringForSelf) {
    await assertCurlerNotAlreadyRegistered(registration, curler.id);
  }

  if (!input.registeringForSelf && submitter.id !== curler.id && normalizeEmail(submitter.email ?? '') !== normalizeEmail(curler.email ?? '')) {
    await db
      .insert(schema.memberAccountAccessDelegations)
      .values({ grantor_member_id: curler.id, grantee_member_id: submitter.id })
      .onConflictDoNothing();
  }

  const demographicsSource = input.registeringForSelf ? (input.submitter ?? input.curler) : input.curler;
  const demographicsComplete = curlerDemographicsAreComplete(
    {
      ...demographicsSource,
      email: input.registeringForSelf ? (submitter.email ?? input.curler.email) : resolvedCurlerEmail,
    },
    normalizeMemberDateOfBirth(curler.dateOfBirth),
  );

  const [row] = await db
    .update(schema.curlingRegistrations)
    .set({
      submitted_by_member_id: submitter.id,
      curler_member_id: curler.id,
      returning_member_answer: 0,
      registering_for_self: input.registeringForSelf ? 1 : 0,
      demographics_current_confirmed: demographicsComplete ? 1 : 0,
      status: 'policies_incomplete',
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(schema.curlingRegistrations.id, input.registrationId))
    .returning();

  return { registration: mapRegistration(row), submitter, curler };
}

export async function acceptPolicies(registrationId: number, actorMemberId: number): Promise<void> {
  const registration = await getRegistrationById(registrationId);
  if (!registration?.curler_member_id) {
    throw new RegistrationShellValidationError({ registration: 'A curler must be selected before accepting policies.' });
  }
  const { db, schema } = getDrizzleDb();
  for (const policy of REQUIRED_REGISTRATION_POLICIES) {
    const acceptedAt = new Date();
    await db
      .insert(schema.registrationPolicyAcceptances)
      .values({
        registration_id: registrationId,
        policy_type: policy.type,
        policy_url: policy.url,
        policy_version: policy.version,
        accepted_by_member_id: actorMemberId,
        accepted_for_member_id: registration.curler_member_id,
        accepted_at: acceptedAt,
      } as any)
      .onConflictDoUpdate({
        target: [schema.registrationPolicyAcceptances.registration_id, schema.registrationPolicyAcceptances.policy_type],
        set: {
          accepted_by_member_id: actorMemberId,
          accepted_for_member_id: registration.curler_member_id,
          accepted_at: acceptedAt as any,
          policy_url: policy.url,
          policy_version: policy.version,
        },
      });
  }
  await db
    .update(schema.curlingRegistrations)
    .set({ status: 'demographics_incomplete', updated_at: sql`CURRENT_TIMESTAMP` })
    .where(eq(schema.curlingRegistrations.id, registrationId));
}

export async function updateCurlerDemographics(
  registrationId: number,
  input: Partial<MemberDemographicsInput> & Pick<MemberDemographicsInput, 'firstName' | 'lastName' | 'email' | 'phone' | 'mailingAddress' | 'emergencyContactName' | 'emergencyContactPhone'> & { dateOfBirth?: string },
  confirmedCurrent = false,
): Promise<void> {
  const registration = await getRegistrationById(registrationId);
  if (!registration?.curler_member_id) {
    throw new RegistrationShellValidationError({ curler: 'A curler must be selected before demographics can be updated.' });
  }
  const { db, schema } = getDrizzleDb();
  const curlerRows = await db
    .select({ date_of_birth: schema.members.date_of_birth })
    .from(schema.members)
    .where(eq(schema.members.id, registration.curler_member_id))
    .limit(1);
  const existingDateOfBirth = normalizeMemberDateOfBirth(curlerRows[0]?.date_of_birth);
  const incomingDateOfBirth = input.dateOfBirth?.trim() || '';
  if (existingDateOfBirth && incomingDateOfBirth && incomingDateOfBirth !== existingDateOfBirth) {
    throw new RegistrationShellValidationError({
      dateOfBirth: 'Date of birth cannot be changed once it has been set.',
    });
  }
  const resolvedDateOfBirth = existingDateOfBirth ?? (incomingDateOfBirth || null);
  if (!resolvedDateOfBirth) {
    throw new RegistrationShellValidationError({
      dateOfBirth: 'Enter your date of birth before saving.',
    });
  }
  validateDemographics(input, resolvedDateOfBirth);
  await assertSpecialLinkCurlerEmail(registration, input.email);
  try {
    await applyMemberDemographicsUpdate(
      registration.curler_member_id,
      {
        firstName: input.firstName,
        lastName: input.lastName,
        dateOfBirth: resolvedDateOfBirth,
        email: input.email,
        phone: input.phone,
        mailingAddress: input.mailingAddress,
        emergencyContactName: input.emergencyContactName,
        emergencyContactPhone: input.emergencyContactPhone,
        preferredPronouns: input.preferredPronouns ?? '',
        usaCurlingCompetitionGender: input.usaCurlingCompetitionGender ?? '',
      },
      { registrationUpdate: true, resolvedDateOfBirth },
    );
  } catch (error) {
    if (error instanceof MemberDemographicsUpdateError) {
      throw new RegistrationShellValidationError(error.details);
    }
    throw error;
  }
  await db
    .update(schema.curlingRegistrations)
    .set({
      demographics_current_confirmed: confirmedCurrent === false ? 0 : 1,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(schema.curlingRegistrations.id, registrationId));
}

export async function updateCurlerNameTag(
  registrationId: number,
  input: {
    nameTagName?: string;
    nameTagIncludePronouns?: boolean | null;
    replacementQuantity?: number | null;
  },
): Promise<void> {
  const registration = await getRegistrationById(registrationId);
  if (!registration?.curler_member_id) {
    throw new RegistrationShellValidationError({ curler: 'A curler must be selected before a name tag can be saved.' });
  }
  const isReturningMember = registration.returning_member_answer === 1;
  const { db, schema } = getDrizzleDb();
  const [curler] = await db
    .select({
      preferred_pronouns: schema.members.preferred_pronouns,
    })
    .from(schema.members)
    .where(eq(schema.members.id, registration.curler_member_id))
    .limit(1);
  const preferredPronouns = curler?.preferred_pronouns ?? '';
  const replacementQuantity = isReturningMember
    ? parseNameTagReplacementQuantity(input.replacementQuantity)
    : null;
  const message = nameTagStepValidationMessage({
    isReturningMember,
    name: input.nameTagName,
    includePronouns: nameTagPronounsAreIncludable(preferredPronouns)
      ? input.nameTagIncludePronouns
      : false,
    preferredPronouns,
    replacementQuantity,
  });
  if (message) {
    throw new RegistrationShellValidationError({ nameTag: message });
  }
  await db
    .update(schema.curlingRegistrations)
    .set({
      name_tag_replacement_quantity: replacementQuantity,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(schema.curlingRegistrations.id, registrationId));
  if (isReturningMember && replacementQuantity === 0) {
    return;
  }
  const name = normalizeNameTagName(input.nameTagName);
  const includePronouns = resolveNameTagIncludePronounsForSave(
    preferredPronouns,
    input.nameTagIncludePronouns,
  );
  await db
    .update(schema.members)
    .set({
      name_tag_name: name,
      name_tag_include_pronouns: includePronouns ? 1 : 0,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(schema.members.id, registration.curler_member_id));
}

export async function updateGuardian(registrationId: number, input: GuardianInput): Promise<void> {
  validateGuardian(input);
  const registration = await getRegistrationById(registrationId);
  const { db, schema } = getDrizzleDb();
  await db
    .update(schema.curlingRegistrations)
    .set({
      guardian_first_name: normalizePersonName(input.firstName),
      guardian_last_name: normalizePersonName(input.lastName),
      guardian_email: normalizeEmail(input.email),
      guardian_phone: input.phone.trim(),
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(schema.curlingRegistrations.id, registrationId));
  if (registration?.curler_member_id) {
    await applyMemberGuardianUpdate(registration.curler_member_id, input);
  }
}

export async function completeShell(registrationId: number): Promise<RegistrationShellRow> {
  const payload = await getRegistrationShellPayload(registrationId);
  if (!payload) throw new RegistrationShellValidationError({ registration: 'Registration was not found.' });
  const { registration, curler, policiesComplete, isMinor } = payload;
  const details: Record<string, string> = {};
  if (!registration.submitted_by_member_id) details.submitter = 'The submitting user is required.';
  if (!registration.curler_member_id) details.curler = 'The curler is required.';
  if (!policiesComplete) details.policies = 'All required policies must be accepted.';
  const demographicsIncomplete =
    !curler?.firstName ||
    !curler.lastName ||
    !curler.dateOfBirth ||
    !curler.email ||
    !curler.phone ||
    !curler.mailingAddress ||
    (!isMinor && (!curler.emergencyContactName || !curler.emergencyContactPhone));
  if (demographicsIncomplete) {
    details.demographics = 'Required curler demographic information is incomplete.';
  }
  if (
    !nameTagStepIsComplete({
      isReturningMember: registration.returning_member_answer === 1,
      name: curler?.nameTagName,
      includePronouns: curler?.nameTagIncludePronouns,
      replacementQuantity: registration.name_tag_replacement_quantity,
    })
  ) {
    details.nameTag =
      registration.returning_member_answer === 1
        ? 'Choose whether to purchase a replacement name tag.'
        : 'Enter the name to print on your name tag.';
  }
  if (isMinor && (!registration.guardian_first_name || !registration.guardian_last_name || !registration.guardian_email || !registration.guardian_phone)) {
    details.guardian = 'Parent/guardian information is required for minors.';
  }
  if (Object.keys(details).length > 0) throw new RegistrationShellValidationError(details);

  const { db, schema } = getDrizzleDb();
  const [row] = await db
    .update(schema.curlingRegistrations)
    .set({
      status: 'shell_complete',
      shell_completed_at: new Date() as any,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where(eq(schema.curlingRegistrations.id, registrationId))
    .returning();
  return mapRegistration(row);
}

export type GuestRegistrationSubmitInput = {
  seasonId: number;
  sessionId: number;
  registeringForSelf: boolean;
  useSubmitterEmailForCurler?: boolean;
  submitter?: Partial<MemberDemographicsInput> & { email: string };
  curler: Omit<MemberDemographicsInput, 'dateOfBirth' | 'preferredPronouns' | 'usaCurlingCompetitionGender'> & {
    dateOfBirth?: string;
    preferredPronouns?: string;
    usaCurlingCompetitionGender?: string;
  };
  nameTagName: string;
  nameTagIncludePronouns: boolean;
  guardian?: GuardianInput;
  membershipChoice: 'regular' | 'social' | 'junior_recreational';
  basicIcePrivileges: boolean;
  studentDiscountClaimed: boolean;
  studentInstitution: string | null;
  reciprocalDiscountClaimed: boolean;
  reciprocalClubName: string | null;
  experienceType: 'none_or_minimal' | 'specified_years' | 'known_existing';
  experienceSelfReportedYears: number | null;
  usaCurlingMembershipOptIn?: boolean;
  uswcaMembershipOptIn?: boolean;
  juniorAssistancePercent?: number;
  payLater?: boolean;
  membershipCommitteeComments?: string | null;
  icePrivilegesChoice?: 'none' | 'league_play' | 'basic_ice';
  desiredLeagueCount?: number | null;
  priorities?: Array<{
    leagueId: number;
    priorityRank: number;
    byotTeammateText?: string | null;
    teamRosterPlacements?: Array<{ memberId: number }> | null;
  }>;
  basicIceFallbackInterest?: boolean | null;
  tuesdayBackupWaitlistId?: number | null;
};

export async function submitGuestRegistration(
  input: GuestRegistrationSubmitInput & { earlyAccessUnlocked?: boolean },
  frontendBaseUrl?: string,
) {
  await assertRegistrationOpen(input.seasonId, input.sessionId, {
    earlyAccessUnlocked: input.earlyAccessUnlocked,
  });
  validateDemographics(input.curler, input.curler.dateOfBirth || null);
  const minor = isMinorOnRegistrationDate(input.curler.dateOfBirth || null);
  if (minor) {
    if (!input.guardian) {
      throw new RegistrationShellValidationError({ guardian: 'Parent/guardian information is required for minors.' });
    }
    validateGuardian(input.guardian);
  }
  if (!input.registeringForSelf) {
    const s = input.submitter ?? input.curler;
    assertValidEmail(s.email || '', 'submitterEmail');
  }

  const draft = await insertEmptyGuestRegistrationDraft({
    seasonId: input.seasonId,
    sessionId: input.sessionId,
    earlyAccessUnlocked: input.earlyAccessUnlocked,
  });
  const { submitter } = await attachNewCurler({
    registrationId: draft.id,
    registeringForSelf: input.registeringForSelf,
    submitter: input.registeringForSelf ? undefined : input.submitter ?? input.curler,
    curler: input.curler,
    useSubmitterEmailForCurler: input.useSubmitterEmailForCurler,
  });
  await acceptPolicies(draft.id, submitter.id);
  await updateCurlerDemographics(draft.id, input.curler, false);
  await updateCurlerNameTag(draft.id, {
    nameTagName: input.nameTagName,
    nameTagIncludePronouns: input.nameTagIncludePronouns,
  });
  if (minor && input.guardian) {
    await updateGuardian(draft.id, input.guardian);
  }
  await completeShell(draft.id);

  const { db, schema } = getDrizzleDb();
  const [actorRow] = await db.select().from(schema.members).where(eq(schema.members.id, submitter.id)).limit(1);
  if (!actorRow) {
    throw new RegistrationShellValidationError({ registration: 'Could not load submitting member profile.' });
  }
  const actor = actorRow as Member;

  const membershipPayment = await import('./registrationMembershipPaymentService.js');
  if (input.membershipChoice === 'social' || input.membershipChoice === 'junior_recreational') {
    await membershipPayment.updateMembership(draft.id, actor, {
      membershipOption: input.membershipChoice,
      basicIcePrivileges: false,
      juniorAssistancePercent:
        input.membershipChoice === 'junior_recreational' ? input.juniorAssistancePercent ?? 0 : 0,
      usaCurlingMembershipOptIn: input.usaCurlingMembershipOptIn,
      uswcaMembershipOptIn: input.uswcaMembershipOptIn,
    });
  } else {
    const resolvedExperienceType =
      input.experienceType === 'known_existing' ? 'none_or_minimal' : input.experienceType;
    await membershipPayment.updateMembership(draft.id, actor, {
      membershipOption: 'regular',
      basicIcePrivileges: false,
      usaCurlingMembershipOptIn: input.usaCurlingMembershipOptIn,
      uswcaMembershipOptIn: input.uswcaMembershipOptIn,
    });
    await membershipPayment.updateDiscounts(draft.id, actor, {
      studentDiscountClaimed: input.studentDiscountClaimed,
      studentInstitution: input.studentInstitution,
      reciprocalDiscountClaimed: input.reciprocalDiscountClaimed,
      reciprocalClubName: input.reciprocalClubName,
    });
    if (resolvedExperienceType === 'specified_years') {
      const years = input.experienceSelfReportedYears;
      if (years === null || years === undefined) {
        throw new RegistrationShellValidationError({
          experienceSelfReportedYears: 'Years of experience is required.',
        });
      }
      await membershipPayment.updateExperience(draft.id, actor, {
        experienceType: 'specified_years',
        experienceSelfReportedYears: years,
      });
    } else {
      await membershipPayment.updateExperience(draft.id, actor, {
        experienceType: 'none_or_minimal',
        experienceSelfReportedYears: null,
      });
    }
    await membershipPayment.updateMembership(draft.id, actor, {
      membershipOption: 'regular',
      basicIcePrivileges: input.basicIcePrivileges,
      usaCurlingMembershipOptIn: input.usaCurlingMembershipOptIn,
      uswcaMembershipOptIn: input.uswcaMembershipOptIn,
    });
  }

  const belowBasicIceMin =
    input.experienceType === 'none_or_minimal' ||
    (input.experienceType === 'specified_years' &&
      (input.experienceSelfReportedYears == null || Number(input.experienceSelfReportedYears) < 1));
  const icePrivilegesChoice = belowBasicIceMin
    ? 'league_play'
    : input.icePrivilegesChoice ?? (input.basicIcePrivileges ? 'basic_ice' : undefined);
  if (input.membershipChoice !== 'social' && input.membershipChoice !== 'junior_recreational' && icePrivilegesChoice) {
    await membershipPayment.updateIcePrivileges(draft.id, actor, { choice: icePrivilegesChoice });
  }

  if (
    input.membershipChoice !== 'social' &&
    input.membershipChoice !== 'junior_recreational' &&
    ((input.priorities && input.priorities.length > 0) || input.desiredLeagueCount != null)
  ) {
    const { putRegistrationLeaguePriorities } = await import('./registrationLeagueSelectionService.js');
    await putRegistrationLeaguePriorities(draft.id, actor, {
      desiredLeagueCount: input.desiredLeagueCount ?? null,
      priorities: input.priorities ?? [],
      priorLeagueDecisions: [],
      basicIceFallbackInterest: input.basicIceFallbackInterest,
      tuesdayBackupWaitlistId: input.tuesdayBackupWaitlistId,
    });
  }

  return membershipPayment.submitRegistrationMembershipPayment({
    registrationId: draft.id,
    actor,
    payLater: input.payLater,
    membershipCommitteeComments: input.membershipCommitteeComments,
    frontendBaseUrl,
  });
}
