import { sql, eq } from 'drizzle-orm';
import { sqliteTable, text, integer, index, uniqueIndex, real, primaryKey } from 'drizzle-orm/sqlite-core';
import {
  pgTable,
  text as textPg,
  integer as integerPg,
  timestamp,
  time,
  date,
  index as indexPg,
  uniqueIndex as uniqueIndexPg,
  doublePrecision,
  jsonb,
  primaryKey as primaryKeyPg,
} from 'drizzle-orm/pg-core';

// We'll create schemas for both SQLite and PostgreSQL
// The application will use the appropriate one based on database type

// ========== SQLite Schema ==========
export const membersSqlite = sqliteTable('members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  first_name: text('first_name'),
  last_name: text('last_name'),
  date_of_birth: text('date_of_birth'),
  mailing_address: text('mailing_address'),
  emergency_contact_name: text('emergency_contact_name'),
  emergency_contact_phone: text('emergency_contact_phone'),
  preferred_pronouns: text('preferred_pronouns'),
  usa_curling_competition_gender: text('usa_curling_competition_gender').default('Unspecified'),
  usa_curling_membership_opt_in: integer('usa_curling_membership_opt_in'),
  uswca_membership_opt_in: integer('uswca_membership_opt_in'),
  usa_curling_membership_number: text('usa_curling_membership_number'),
  name_tag_name: text('name_tag_name'),
  name_tag_include_pronouns: integer('name_tag_include_pronouns'),
  guardian_first_name: text('guardian_first_name'),
  guardian_last_name: text('guardian_last_name'),
  guardian_email: text('guardian_email'),
  guardian_phone: text('guardian_phone'),
  // Lifetime members do not pay annual membership or registration league fees.
  lifetime_member: integer('lifetime_member').default(0).notNull(),
  is_server_admin: integer('is_server_admin').default(0).notNull(),
  is_calendar_admin: integer('is_calendar_admin').default(0).notNull(),
  is_content_admin: integer('is_content_admin').default(0).notNull(),
  is_sponsor_admin: integer('is_sponsor_admin').default(0).notNull(),
  opted_in_sms: integer('opted_in_sms').default(0).notNull(),
  email_subscribed: integer('email_subscribed').default(1).notNull(),
  email_visible: integer('email_visible').default(0).notNull(),
  phone_visible: integer('phone_visible').default(0).notNull(),
  // Set when the member dismisses or confirms the dashboard contact-settings nudge.
  contact_settings_nudge_dismissed: integer('contact_settings_nudge_dismissed').default(0).notNull(),
  theme_preference: text('theme_preference').default('system'),
  // Session for which the member last dismissed or visited the availability reminder.
  availability_reminder_acked_session_id: integer('availability_reminder_acked_session_id').references(
    () => curlingSessionsSqlite.id,
    { onDelete: 'set null' },
  ),
  baseline_other_club_experience_years: real('baseline_other_club_experience_years').default(0).notNull(),
  baseline_club_experience_years: real('baseline_club_experience_years').default(0).notNull(),
  account_kind: text('account_kind').default('person').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  emailIdx: index('idx_members_email').on(table.email),
  phoneIdx: index('idx_members_phone').on(table.phone),
  accountKindIdx: index('idx_members_account_kind').on(table.account_kind),
}));

export const authCodesSqlite = sqliteTable('auth_codes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  contact: text('contact').notNull(),
  code: text('code').notNull(),
  expires_at: text('expires_at').notNull(),
  used: integer('used').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  contactIdx: index('idx_auth_codes_contact').on(table.contact),
  codeIdx: index('idx_auth_codes_code').on(table.code),
}));

export const authTokensSqlite = sqliteTable('auth_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  actor_member_id: integer('actor_member_id').references(() => membersSqlite.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  expires_at: text('expires_at').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  tokenIdx: index('idx_auth_tokens_token').on(table.token),
  memberIdIdx: index('idx_auth_tokens_member_id').on(table.member_id),
  actorMemberIdIdx: index('idx_auth_tokens_actor_member_id').on(table.actor_member_id),
}));

export const personalAccessTokensSqlite = sqliteTable('personal_access_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  token_hash: text('token_hash').notNull().unique(),
  token_prefix: text('token_prefix').notNull(),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  last_used_at: text('last_used_at'),
  expires_at: text('expires_at'),
  revoked_at: text('revoked_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  tokenHashIdx: index('idx_personal_access_tokens_token_hash').on(table.token_hash),
  memberIdIdx: index('idx_personal_access_tokens_member_id').on(table.member_id),
}));

export const webauthnCredentialsSqlite = sqliteTable('webauthn_credentials', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  credential_id: text('credential_id').notNull().unique(),
  public_key: text('public_key').notNull(),
  counter: integer('counter').notNull().default(0),
  device_type: text('device_type'),
  backed_up: integer('backed_up').default(0).notNull(),
  transports: text('transports'),
  aaguid: text('aaguid'),
  name: text('name').notNull(),
  last_used_at: text('last_used_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  credentialIdIdx: index('idx_webauthn_credentials_credential_id').on(table.credential_id),
  memberIdIdx: index('idx_webauthn_credentials_member_id').on(table.member_id),
}));

export const webauthnChallengesSqlite = sqliteTable('webauthn_challenges', {
  id: text('id').primaryKey(),
  challenge: text('challenge').notNull(),
  purpose: text('purpose').notNull(),
  member_id: integer('member_id').references(() => membersSqlite.id, { onDelete: 'cascade' }),
  expires_at: text('expires_at').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  expiresAtIdx: index('idx_webauthn_challenges_expires_at').on(table.expires_at),
  memberIdIdx: index('idx_webauthn_challenges_member_id').on(table.member_id),
}));

export const rolesSqlite = sqliteTable('roles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  is_system: integer('is_system').default(0).notNull(),
  is_computed: integer('is_computed').default(0).notNull(),
  is_assignable: integer('is_assignable').default(1).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  codeIdx: index('idx_roles_code').on(table.code),
  systemIdx: index('idx_roles_is_system').on(table.is_system),
}));

export const roleScopeRulesSqlite = sqliteTable('role_scope_rules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  role_id: integer('role_id').notNull().references(() => rolesSqlite.id, { onDelete: 'cascade' }),
  scope: text('scope').notNull(),
  effect: text('effect').notNull().$type<'allow' | 'deny'>(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  roleIdIdx: index('idx_role_scope_rules_role_id').on(table.role_id),
  scopeIdx: index('idx_role_scope_rules_scope').on(table.scope),
  uniqueRoleScope: uniqueIndex('role_scope_rules_role_id_scope_unique').on(table.role_id, table.scope),
}));

export const memberRoleAssignmentsSqlite = sqliteTable('member_role_assignments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  role_id: integer('role_id').notNull().references(() => rolesSqlite.id, { onDelete: 'cascade' }),
  resource_type: text('resource_type'),
  resource_id: integer('resource_id'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdIdx: index('idx_member_role_assignments_member_id').on(table.member_id),
  roleIdIdx: index('idx_member_role_assignments_role_id').on(table.role_id),
  resourceIdx: index('idx_member_role_assignments_resource').on(table.resource_type, table.resource_id),
  uniqueMemberRoleContext: uniqueIndex('member_role_assignments_member_role_resource_unique').on(
    table.member_id,
    table.role_id,
    table.resource_type,
    table.resource_id
  ),
}));

export const memberAccountAccessDelegationsSqlite = sqliteTable('member_account_access_delegations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  grantor_member_id: integer('grantor_member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'cascade' }),
  grantee_member_id: integer('grantee_member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  grantorGranteeUnique: uniqueIndex('member_account_access_grantor_grantee_unique').on(
    table.grantor_member_id,
    table.grantee_member_id
  ),
  granteeIdx: index('idx_member_account_access_delegations_grantee').on(table.grantee_member_id),
}));

// ---------- Curling season / league registration (Phase 1) ----------
export type RegistrationPeriodStateSqlite = 'closed' | 'priority' | 'open';
export type CurlingRegistrationStatusSqlite =
  | 'identity_incomplete'
  | 'policies_incomplete'
  | 'demographics_incomplete'
  | 'shell_complete'
  | 'submitted'
  | 'awaiting_staff_review'
  | 'awaiting_placement'
  | 'awaiting_payment'
  | 'payment_started'
  | 'paid'
  | 'confirmed'
  | 'cancelled';
export type CurlingMembershipOptionSqlite = 'none' | 'regular' | 'social' | 'regular_spare_only' | 'junior_recreational';
export type CurlingIcePrivilegesChoiceSqlite = 'none' | 'league_play' | 'basic_ice';
export type CurlingExperienceTypeSqlite = 'none_or_minimal' | 'specified_years' | 'known_existing';
export type CurlingRegistrationPaymentStatusSqlite =
  | 'unpaid'
  | 'checkout_started'
  | 'paid'
  | 'deferred'
  | 'failed'
  | 'refunded';

export type PolicyAcceptanceKindSqlite = 'code_of_conduct' | 'maapp' | 'privacy';
/**
 * Registration answers that are not "a league I want to play in". Leagues the
 * registrant wants live in `registration_league_priorities`.
 */
export type CurlingRegistrationSelectionKindSqlite =
  | 'sabbatical'
  | 'drop'
  | 'junior_recreational'
  | 'spare_only';

export {
  MAX_DESIRED_LEAGUE_COUNT,
  MAX_PROTECTED_CLAIMS,
  type LeaguePriorityGuaranteeLabel,
} from '../registration/leaguePriorityRules.js';
export type CurlingRegistrationSelectionStatusSqlite =
  | 'draft'
  | 'pending'
  | 'confirmed'
  | 'waitlisted'
  | 'offered'
  | 'accepted'
  | 'declined'
  | 'placed'
  | 'not_placed'
  | 'dropped'
  | 'cancelled';

export type SeasonMembershipTypeSqlite = 'regular' | 'social' | 'junior_recreational';
export type SeasonMembershipStatusSqlite = 'pending' | 'active' | 'cancelled' | 'refunded' | 'expired';
export type IcePrivilegeSourceSqlite = 'league' | 'spare_only' | 'program' | 'staff_adjustment';

export type LeagueRosterPlacementTypeSqlite =
  | 'guaranteed_return'
  | 'guaranteed_fallback'
  | 'new_placement'
  | 'waitlist'
  | 'byot'
  | 'play_in'
  | 'staff_manual'
  | 'temporary_sabbatical_fill';

/** Source of a TLINE entry-points ledger row. Only 'manual' is written today; the others are reserved for future automated awards. */
export type LeagueEntryPointsSourceSqlite = 'manual' | 'standings' | 'playdown';
export type LeagueEntryTeamStatusSqlite =
  | 'pending'
  | 'guaranteed'
  | 'playdown'
  | 'entered'
  | 'not_entered'
  | 'withdrawn';

export type CurlingLeagueSabbaticalStatusSqlite =
  | 'active'
  | 'returning'
  | 'released'
  | 'expired'
  | 'staff_overridden'
  | 'cancelled';

export type WaitlistEntryStatusSqlite =
  | 'active'
  | 'offered'
  | 'accepted'
  | 'declined'
  | 'placed'
  | 'removed'
  | 'moved_to_bottom'
  | 'rolled_over'
  | 'cancelled';

export type WaitlistOfferKindSqlite = 'permanent' | 'temporary_sabbatical_fill';
export type WaitlistOfferStatusSqlite =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'expired_accepted'
  | 'expired_declined'
  | 'cancelled';

export type WaitlistAuditSourceSqlite =
  | 'registration_submission'
  | 'waitlist_rollover'
  | 'staff_action'
  | 'member_self'
  | 'offer_response'
  | 'offer_expiration'
  | 'placement_process'
  | 'system_cleanup';

export type WaitlistAuditActionSqlite =
  | 'entry_created'
  | 'entry_removed'
  | 'entry_reordered'
  | 'entry_rolled_over'
  | 'entry_converted_add_to_replace'
  | 'entry_converted_replace_to_add'
  | 'replacement_league_changed'
  | 'offer_sent'
  | 'offer_accepted'
  | 'offer_declined'
  | 'offer_cancelled'
  | 'offer_expired_accepted'
  | 'offer_expired_declined'
  | 'decline_count_changed'
  | 'entry_moved_to_bottom'
  | 'entry_placed'
  | 'staff_correction'
  | 'offer_preference_changed'
  | 'entry_preference_skipped'
  | 'entry_priority_changed'
  | 'waitlist_frozen'
  | 'frozen_count_changed';

export type CurlingDiscountTypeSqlite = 'student' | 'reciprocal' | 'winter_only';
export type CurlingDiscountAmountTypeSqlite = 'dollar' | 'percent';
export type CurlingDiscountScopeSqlite = 'regular_membership' | 'eligible_invoice_items';

export type RegistrationInvoiceStatusSqlite =
  | 'draft'
  | 'deferred'
  | 'awaiting_payment'
  | 'checkout_started'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'refunded';

export type RegistrationInvoiceLineKindSqlite =
  | 'regular_membership_fee'
  | 'social_membership_fee'
  | 'league_fee'
  | 'spare_only_fee'
  | 'sabbatical_fee'
  | 'junior_recreational_fee'
  | 'replacement_name_tag_fee'
  | 'student_discount'
  | 'student_league_discount'
  | 'reciprocal_discount'
  | 'winter_only_discount'
  | 'sabbatical_fill_discount'
  | 'financial_assistance_discount'
  | 'manual_adjustment';

export type FinancialAssistanceStatusSqlite = 'pending' | 'approved' | 'partially_approved' | 'denied' | 'withdrawn';

export type IcePrivilegeRowStatusSqlite = 'pending' | 'active' | 'inactive' | 'cancelled';

export type RegistrationCommunicationDeliveryStatusSqlite = 'pending' | 'sent' | 'failed' | 'suppressed';
export type RegistrationCommunicationMessageTypeSqlite =
  | 'registration_submitted_immediate_payment'
  | 'registration_submitted_deferred_payment'
  | 'registration_payment_received'
  | 'social_membership_confirmation'
  | 'waitlist_joined'
  | 'waitlist_removed_by_member'
  | 'waitlist_changed_by_staff'
  | 'waitlist_offer_permanent'
  | 'waitlist_offer_temporary_sabbatical_fill'
  | 'waitlist_offer_accepted'
  | 'waitlist_offer_declined'
  | 'deferred_registration_payment_link'
  | 'junior_assistance_pending'
  | 'junior_assistance_decision'
  | 'sabbatical_confirmation'
  | 'sabbatical_release'
  | 'byot_registration_confirmation'
  | 'registration_manually_updated_by_staff'
  | 'registration_cancelled_by_member'
  | 'roster_confirmation'
  | 'roster_payment_reminder';

export const curlingSeasonsSqlite = sqliteTable('curling_seasons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  start_date: text('start_date').notNull(),
  end_date: text('end_date').notNull(),
  /** Mautic segment (static list) id for this season's active members. */
  mautic_segment_id: integer('mautic_segment_id'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

export const curlingSessionsSqlite = sqliteTable('curling_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  season_id: integer('season_id')
    .notNull()
    .references(() => curlingSeasonsSqlite.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  start_date: text('start_date').notNull(),
  end_date: text('end_date').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  seasonIdx: index('idx_curling_sessions_season_id').on(table.season_id),
  seasonStartIdx: index('idx_curling_sessions_season_start').on(table.season_id, table.start_date),
}));

export const leaguesSqlite = sqliteTable('leagues', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  session_id: integer('session_id').references(() => curlingSessionsSqlite.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  day_of_week: integer('day_of_week').notNull(),
  format: text('format').notNull().$type<'teams' | 'doubles' | 'instructional'>(),
  start_date: text('start_date').notNull(),
  end_date: text('end_date').notNull(),
  /** Length of each draw slot in minutes (calendar + ice conflict windows). */
  draw_duration_minutes: integer('draw_duration_minutes').notNull().default(120),
  league_type: text('league_type').notNull().default('standard').$type<'standard' | 'bring_your_own_team'>(),
  capacity_type: text('capacity_type').notNull().default('individual').$type<'individual' | 'team'>(),
  capacity_value: integer('capacity_value').default(0).notNull(),
  registration_fee_minor: integer('registration_fee_minor').default(0).notNull(),
  registration_fee_override_minor: integer('registration_fee_override_minor'),
  requires_club_membership: integer('requires_club_membership').default(1).notNull(),
  min_experience_years: real('min_experience_years'),
  max_experience_years: real('max_experience_years'),
  min_age: integer('min_age'),
  max_age: integer('max_age'),
  first_day_of_play: text('first_day_of_play'),
  last_day_of_play: text('last_day_of_play'),
  allows_waitlist: integer('allows_waitlist').default(1).notNull(),
  waitlist_id: integer('waitlist_id'),
  is_play_in_based: integer('is_play_in_based').default(0).notNull(),
  /** When set, Junior Recreational membership places registrants on this league's roster. */
  is_junior_recreational: integer('is_junior_recreational').default(0).notNull(),
  /** When set, returning members can receive a guaranteed return without counting toward the 2-league return quota. */
  exempt_from_return_quota: integer('exempt_from_return_quota').default(0).notNull(),
  /** Number of roster spots decided by playdowns for play-in based leagues (auto-entry spots = capacity_value - play_in_spot_count). */
  play_in_spot_count: integer('play_in_spot_count').default(2).notNull(),
  allows_sabbatical: integer('allows_sabbatical').default(1).notNull(),
  allows_drop_ins: integer('allows_drop_ins').default(0).notNull(),
  drop_in_fee_minor: integer('drop_in_fee_minor'),
  /** When 0, members cannot see the league teams list. Managers can still manage teams. */
  teams_published: integer('teams_published').default(1).notNull(),
  predecessor_league_id: integer('predecessor_league_id'),
  successor_league_id: integer('successor_league_id'),
  public_notes: text('public_notes'),
  /** Optional URL shown as an Additional rules link on the public leagues page. */
  additional_rules_url: text('additional_rules_url'),
  team_formation: text('team_formation').notNull().default('coordinator').$type<'coordinator' | 'skips_draft'>(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  sessionIdx: index('idx_leagues_session_id').on(table.session_id),
  predIdx: index('idx_leagues_predecessor_league_id').on(table.predecessor_league_id),
  succIdx: index('idx_leagues_successor_league_id').on(table.successor_league_id),
  waitlistIdx: index('idx_leagues_waitlist_id').on(table.waitlist_id),
  leagueTypeIdx: index('idx_leagues_league_type').on(table.league_type),
}));

export type LeagueWaitlistStatusSqlite = 'active' | 'archived';

export const leagueWaitlistsSqlite = sqliteTable('league_waitlists', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  status: text('status').notNull().default('active').$type<LeagueWaitlistStatusSqlite>(),
  /** First N stored-order entries are frozen; additional joiners cannot pass them. */
  frozen_entry_count: integer('frozen_entry_count').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  statusIdx: index('idx_league_waitlists_status').on(table.status),
}));

export const registrationStateTransitionsSqlite = sqliteTable('registration_state_transitions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  season_id: integer('season_id')
    .notNull()
    .references(() => curlingSeasonsSqlite.id, { onDelete: 'cascade' }),
  session_id: integer('session_id')
    .notNull()
    .references(() => curlingSessionsSqlite.id, { onDelete: 'cascade' }),
  effective_at: text('effective_at').notNull(),
  state: text('state').notNull().$type<RegistrationPeriodStateSqlite>(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  seasonIdx: index('idx_registration_state_transitions_season_id').on(table.season_id),
  sessionIdx: index('idx_registration_state_transitions_session_id').on(table.session_id),
  lookupIdx: index('idx_registration_state_transitions_lookup').on(table.season_id, table.session_id, table.effective_at),
}));

export const curlingRegistrationsSqlite = sqliteTable('curling_registrations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  season_id: integer('season_id')
    .notNull()
    .references(() => curlingSeasonsSqlite.id, { onDelete: 'restrict' }),
  session_id: integer('session_id')
    .notNull()
    .references(() => curlingSessionsSqlite.id, { onDelete: 'restrict' }),
  submitted_by_member_id: integer('submitted_by_member_id').references(() => membersSqlite.id, { onDelete: 'restrict' }),
  curler_member_id: integer('curler_member_id').references(() => membersSqlite.id, { onDelete: 'restrict' }),
  returning_member_answer: integer('returning_member_answer'),
  registering_for_self: integer('registering_for_self'),
  demographics_current_confirmed: integer('demographics_current_confirmed').default(0).notNull(),
  guardian_first_name: text('guardian_first_name'),
  guardian_last_name: text('guardian_last_name'),
  guardian_email: text('guardian_email'),
  guardian_phone: text('guardian_phone'),
  membership_option: text('membership_option').notNull().default('none').$type<CurlingMembershipOptionSqlite>(),
  ice_privileges_choice: text('ice_privileges_choice').notNull().default('none').$type<CurlingIcePrivilegesChoiceSqlite>(),
  experience_type: text('experience_type').$type<CurlingExperienceTypeSqlite>(),
  experience_self_reported_years: real('experience_self_reported_years'),
  student_discount_claimed: integer('student_discount_claimed').default(0).notNull(),
  student_institution: text('student_institution'),
  reciprocal_discount_claimed: integer('reciprocal_discount_claimed').default(0).notNull(),
  reciprocal_club_name: text('reciprocal_club_name'),
  last_fee_preview_json: text('last_fee_preview_json'),
  payment_decision_json: text('payment_decision_json'),
  desired_league_count: integer('desired_league_count'),
  basic_ice_fallback_interest: integer('basic_ice_fallback_interest'),
  tuesday_backup_waitlist_id: integer('tuesday_backup_waitlist_id'),
  membership_committee_comments: text('membership_committee_comments'),
  name_tag_replacement_quantity: integer('name_tag_replacement_quantity'),
  usa_curling_membership_opt_in: integer('usa_curling_membership_opt_in'),
  uswca_membership_opt_in: integer('uswca_membership_opt_in'),
  special_link_id: integer('special_link_id'),
  status: text('status').notNull().default('identity_incomplete').$type<CurlingRegistrationStatusSqlite>(),
  shell_completed_at: text('shell_completed_at'),
  submitted_at: text('submitted_at'),
  cancelled_at: text('cancelled_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  seasonIdx: index('idx_curling_registrations_season_id').on(table.season_id),
  sessionIdx: index('idx_curling_registrations_session_id').on(table.session_id),
  curlerIdx: index('idx_curling_registrations_curler_member_id').on(table.curler_member_id),
  submitterIdx: index('idx_curling_registrations_submitted_by_member_id').on(table.submitted_by_member_id),
  statusIdx: index('idx_curling_registrations_status').on(table.status),
  resumeIdx: index('idx_curling_registrations_resume').on(table.season_id, table.session_id, table.curler_member_id, table.status),
  specialLinkIdx: index('idx_curling_registrations_special_link_id').on(table.special_link_id),
}));

/** Staff-issued membership registration invites that work when registration is closed. */
export const registrationSpecialLinksSqlite = sqliteTable('registration_special_links', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  season_id: integer('season_id')
    .notNull()
    .references(() => curlingSeasonsSqlite.id, { onDelete: 'restrict' }),
  session_id: integer('session_id')
    .notNull()
    .references(() => curlingSessionsSqlite.id, { onDelete: 'restrict' }),
  token: text('token').notNull(),
  label: text('label'),
  registrant_email: text('registrant_email').notNull(),
  allow_league_registration: integer('allow_league_registration').default(0).notNull(),
  allowed_league_ids: text('allowed_league_ids'),
  used: integer('used').default(0).notNull(),
  invalidated: integer('invalidated').default(0).notNull(),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  used_at: text('used_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  sessionIdx: index('idx_registration_special_links_session_id').on(table.session_id),
  tokenIdx: uniqueIndex('registration_special_links_token_unique').on(table.token),
}));

export const curlingLeagueSabbaticalsSqlite = sqliteTable('curling_league_sabbaticals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  partner_member_id: integer('partner_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  lineage_key: text('lineage_key'),
  original_league_id: integer('original_league_id')
    .notNull()
    .references(() => leaguesSqlite.id, { onDelete: 'restrict' }),
  current_league_id: integer('current_league_id')
    .notNull()
    .references(() => leaguesSqlite.id, { onDelete: 'restrict' }),
  source_registration_id: integer('source_registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  first_sabbatical_league_id: integer('first_sabbatical_league_id')
    .notNull()
    .references(() => leaguesSqlite.id, { onDelete: 'restrict' }),
  first_sabbatical_start_date: text('first_sabbatical_start_date').notNull(),
  status: text('status').notNull().default('active').$type<CurlingLeagueSabbaticalStatusSqlite>(),
  staff_override: integer('staff_override').default(0).notNull(),
  staff_override_reason: text('staff_override_reason'),
  released_at: text('released_at'),
  released_reason: text('released_reason'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdx: index('idx_curling_league_sabbaticals_member_id').on(table.member_id),
  partnerMemberIdx: index('idx_curling_league_sabbaticals_partner_member_id').on(table.partner_member_id),
  leagueIdx: index('idx_curling_league_sabbaticals_current_league_id').on(table.current_league_id),
  statusIdx: index('idx_curling_league_sabbaticals_status').on(table.status),
  firstStartIdx: index('idx_curling_league_sabbaticals_first_start').on(table.first_sabbatical_start_date),
}));

export const registrationPolicyAcceptancesSqlite = sqliteTable('registration_policy_acceptances', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  registration_id: integer('registration_id')
    .notNull()
    .references(() => curlingRegistrationsSqlite.id, { onDelete: 'cascade' }),
  policy_type: text('policy_type').notNull().$type<PolicyAcceptanceKindSqlite>(),
  policy_url: text('policy_url').notNull(),
  accepted_by_member_id: integer('accepted_by_member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  accepted_for_member_id: integer('accepted_for_member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  accepted_at: text('accepted_at').notNull(),
  policy_version: text('policy_version'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  regIdx: index('idx_registration_policy_acceptances_registration_id').on(table.registration_id),
  regPolicyUnique: uniqueIndex('registration_policy_acceptances_registration_policy_unique').on(
    table.registration_id,
    table.policy_type
  ),
}));

export const registrationSelectionsSqlite = sqliteTable('registration_selections', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  registration_id: integer('registration_id')
    .notNull()
    .references(() => curlingRegistrationsSqlite.id, { onDelete: 'cascade' }),
  league_id: integer('league_id').references(() => leaguesSqlite.id, { onDelete: 'set null' }),
  selection_type: text('selection_type').notNull().$type<CurlingRegistrationSelectionKindSqlite>(),
  rank: integer('rank'),
  replaces_league_id: integer('replaces_league_id').references(() => leaguesSqlite.id, { onDelete: 'set null' }),
  related_sabbatical_id: integer('related_sabbatical_id').references(() => curlingLeagueSabbaticalsSqlite.id, {
    onDelete: 'set null',
  }),
  is_temporary_sabbatical_fill: integer('is_temporary_sabbatical_fill').default(0).notNull(),
  byot_teammate_text: text('byot_teammate_text'),
  team_roster_placements: text('team_roster_placements'),
  status: text('status').notNull().default('draft').$type<CurlingRegistrationSelectionStatusSqlite>(),
  fee_amount_minor_snapshot: integer('fee_amount_minor_snapshot').default(0).notNull(),
  discount_amount_minor_snapshot: integer('discount_amount_minor_snapshot').default(0).notNull(),
  notes: text('notes'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  regIdx: index('idx_registration_selections_registration_id').on(table.registration_id),
  leagueIdx: index('idx_registration_selections_league_id').on(table.league_id),
  typeIdx: index('idx_registration_selections_selection_type').on(table.selection_type),
  statusIdx: index('idx_registration_selections_status').on(table.status),
}));

/**
 * The registrant's prioritized list of leagues they want to play in, most wanted
 * first. Source of truth for league demand; guarantee labels are derived from
 * rank plus return rights, never stored. See docs/registration/league-priority.md.
 */
export const registrationLeaguePrioritiesSqlite = sqliteTable('registration_league_priorities', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  registration_id: integer('registration_id')
    .notNull()
    .references(() => curlingRegistrationsSqlite.id, { onDelete: 'cascade' }),
  league_id: integer('league_id')
    .notNull()
    .references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  /** 1-based and contiguous within a registration. */
  priority_rank: integer('priority_rank').notNull(),
  /** Newline-separated names of teammates who do not yet have member accounts. */
  byot_teammate_text: text('byot_teammate_text'),
  /** JSON array of `{ memberId }` for teammates with member accounts. */
  team_roster_placements: text('team_roster_placements'),
  fee_amount_minor_snapshot: integer('fee_amount_minor_snapshot').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  regIdx: index('idx_registration_league_priorities_registration_id').on(table.registration_id),
  leagueIdx: index('idx_registration_league_priorities_league_id').on(table.league_id),
  regLeagueUnique: uniqueIndex('registration_league_priorities_registration_league_unique').on(
    table.registration_id,
    table.league_id,
  ),
  regRankUnique: uniqueIndex('registration_league_priorities_registration_rank_unique').on(
    table.registration_id,
    table.priority_rank,
  ),
}));

export const financialAssistanceRequestsSqlite = sqliteTable('financial_assistance_requests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  registration_id: integer('registration_id')
    .notNull()
    .references(() => curlingRegistrationsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  requested_percentage: real('requested_percentage').notNull(),
  approved_percentage: real('approved_percentage'),
  status: text('status').notNull().default('pending').$type<FinancialAssistanceStatusSqlite>(),
  reviewed_by_member_id: integer('reviewed_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  reviewed_at: text('reviewed_at'),
  staff_notes: text('staff_notes'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  regIdx: index('idx_financial_assistance_requests_registration_id').on(table.registration_id),
}));

export const registrationInvoicesSqlite = sqliteTable('registration_invoices', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  registration_id: integer('registration_id')
    .notNull()
    .references(() => curlingRegistrationsSqlite.id, { onDelete: 'cascade' }),
  payer_member_id: integer('payer_member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  status: text('status').notNull().default('draft').$type<RegistrationInvoiceStatusSqlite>(),
  subtotal_minor: integer('subtotal_minor').default(0).notNull(),
  discount_minor: integer('discount_minor').default(0).notNull(),
  total_minor: integer('total_minor').default(0).notNull(),
  currency: text('currency').notNull().default('usd'),
  deferred: integer('deferred').default(0).notNull(),
  deferred_reason: text('deferred_reason'),
  stripe_checkout_session_id: text('stripe_checkout_session_id'),
  stripe_payment_intent_id: text('stripe_payment_intent_id'),
  payment_order_id: integer('payment_order_id'),
  paid_at: text('paid_at'),
  offline_payment_note: text('offline_payment_note'),
  offline_recorded_by_member_id: integer('offline_recorded_by_member_id').references(() => membersSqlite.id, {
    onDelete: 'set null',
  }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  regIdx: index('idx_registration_invoices_registration_id').on(table.registration_id),
  payerIdx: index('idx_registration_invoices_payer_member_id').on(table.payer_member_id),
  statusIdx: index('idx_registration_invoices_status').on(table.status),
  checkoutIdx: index('idx_registration_invoices_stripe_checkout_session_id').on(table.stripe_checkout_session_id),
}));

export const registrationInvoiceLineItemsSqlite = sqliteTable('registration_invoice_line_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  invoice_id: integer('invoice_id')
    .notNull()
    .references(() => registrationInvoicesSqlite.id, { onDelete: 'cascade' }),
  line_type: text('line_type').notNull().$type<RegistrationInvoiceLineKindSqlite>(),
  description: text('description').notNull(),
  related_league_id: integer('related_league_id').references(() => leaguesSqlite.id, { onDelete: 'set null' }),
  related_selection_id: integer('related_selection_id').references(() => registrationSelectionsSqlite.id, {
    onDelete: 'set null',
  }),
  amount_minor: integer('amount_minor').notNull(),
  discount_eligible: integer('discount_eligible').default(1).notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  invoiceIdx: index('idx_registration_invoice_line_items_invoice_id').on(table.invoice_id),
}));

export type RegistrationPaymentItemLineTypeSqlite =
  | 'regular_membership_fee'
  | 'social_membership_fee'
  | 'junior_recreational_fee'
  | 'league_fee'
  | 'spare_only_fee'
  | 'sabbatical_fee'
  | 'replacement_name_tag_fee'
  | 'student_discount'
  | 'student_league_discount'
  | 'reciprocal_discount'
  | 'winter_only_discount'
  | 'sabbatical_fill_discount'
  | 'financial_assistance_discount';

export const registrationPaymentItemNamesSqlite = sqliteTable('registration_payment_item_names', {
  line_type: text('line_type').primaryKey().notNull().$type<RegistrationPaymentItemLineTypeSqlite>(),
  payment_item_name: text('payment_item_name'),
});

export const registrationPriceSettingsSqlite = sqliteTable('registration_price_settings', {
  scope: text('scope').primaryKey().notNull().default('singleton'),
  regular_membership_fee_minor: integer('regular_membership_fee_minor').default(0).notNull(),
  social_membership_fee_minor: integer('social_membership_fee_minor').default(0).notNull(),
  spare_only_ice_privilege_fee_minor: integer('spare_only_ice_privilege_fee_minor').default(0).notNull(),
  sabbatical_fee_minor: integer('sabbatical_fee_minor').default(0).notNull(),
  junior_recreational_fee_minor: integer('junior_recreational_fee_minor').default(0).notNull(),
  default_league_fee_minor: integer('default_league_fee_minor').default(0).notNull(),
  replacement_name_tag_fee_minor: integer('replacement_name_tag_fee_minor').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

export const registrationDiscountSettingsSqlite = sqliteTable('registration_discount_settings', {
  scope: text('scope').primaryKey().notNull().default('singleton'),
  student_discount_amount_type: text('student_discount_amount_type')
    .notNull()
    .default('dollar')
    .$type<'dollar' | 'percent'>(),
  student_discount_amount_value: integer('student_discount_amount_value').default(0).notNull(),
  reciprocal_discount_amount_type: text('reciprocal_discount_amount_type')
    .notNull()
    .default('dollar')
    .$type<'dollar' | 'percent'>(),
  reciprocal_discount_amount_value: integer('reciprocal_discount_amount_value').default(0).notNull(),
  winter_only_discount_amount_type: text('winter_only_discount_amount_type')
    .notNull()
    .default('dollar')
    .$type<'dollar' | 'percent'>(),
  winter_only_discount_amount_value: integer('winter_only_discount_amount_value').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

/** Singleton: optional password gate for early (pre-priority) registration access. */
export const registrationEarlyAccessSettingsSqlite = sqliteTable('registration_early_access_settings', {
  scope: text('scope').primaryKey().notNull().default('singleton'),
  enabled: integer('enabled').default(0).notNull(),
  password_hash: text('password_hash'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

/** Singleton: hide league placement and hold related emails while staff assign leagues. */
export const registrationLeagueProcessingSettingsSqlite = sqliteTable('registration_league_processing_settings', {
  scope: text('scope').primaryKey().notNull().default('singleton'),
  enabled: integer('enabled').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

/** Singleton: last parent-org confirmation email blast started from Org rosters. */
export const parentOrgConfirmationEmailStateSqlite = sqliteTable('parent_org_confirmation_email_state', {
  scope: text('scope').primaryKey().notNull().default('singleton'),
  last_queued_at: text('last_queued_at'),
  last_queued_count: integer('last_queued_count').default(0).notNull(),
  last_skipped_no_email: integer('last_skipped_no_email').default(0).notNull(),
  last_confirm_by_date: text('last_confirm_by_date'),
  last_actor_member_id: integer('last_actor_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

export type RosterConfirmationEmailJobStatusSqlite = 'running' | 'completed' | 'failed';

/** Background send job for roster confirmation emails. */
export const rosterConfirmationEmailJobsSqlite = sqliteTable('roster_confirmation_email_jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  session_id: integer('session_id')
    .notNull()
    .references(() => curlingSessionsSqlite.id, { onDelete: 'cascade' }),
  actor_member_id: integer('actor_member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  status: text('status').notNull().$type<RosterConfirmationEmailJobStatusSqlite>(),
  unsent_only: integer('unsent_only').notNull().default(0),
  frontend_base_url: text('frontend_base_url'),
  member_ids_json: text('member_ids_json').notNull(),
  cursor: integer('cursor').notNull().default(0),
  total: integer('total').notNull().default(0),
  sent: integer('sent').notNull().default(0),
  skipped: integer('skipped').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  errors_json: text('errors_json').notNull().default('[]'),
  started_at: text('started_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
  finished_at: text('finished_at'),
}, (table) => ({
  sessionIdx: index('idx_roster_confirmation_email_jobs_session_id').on(table.session_id),
  statusIdx: index('idx_roster_confirmation_email_jobs_status').on(table.status),
}));

/** Per season/session deadline for voluntary "pay later" registration payment. */
export const registrationPaymentDeadlinesSqlite = sqliteTable('registration_payment_deadlines', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  season_id: integer('season_id')
    .notNull()
    .references(() => curlingSeasonsSqlite.id, { onDelete: 'cascade' }),
  session_id: integer('session_id')
    .notNull()
    .references(() => curlingSessionsSqlite.id, { onDelete: 'cascade' }),
  payment_deadline_at: text('payment_deadline_at').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  seasonSessionUnique: uniqueIndex('registration_payment_deadlines_season_session_unique').on(
    table.season_id,
    table.session_id,
  ),
  seasonIdx: index('idx_registration_payment_deadlines_season_id').on(table.season_id),
  sessionIdx: index('idx_registration_payment_deadlines_session_id').on(table.session_id),
}));

export const seasonMembershipsSqlite = sqliteTable('season_memberships', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  season_id: integer('season_id')
    .notNull()
    .references(() => curlingSeasonsSqlite.id, { onDelete: 'cascade' }),
  membership_type: text('membership_type').notNull().$type<SeasonMembershipTypeSqlite>(),
  starts_at: text('starts_at').notNull(),
  ends_at: text('ends_at').notNull(),
  source_registration_id: integer('source_registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  payment_order_id: integer('payment_order_id'),
  status: text('status').notNull().default('pending').$type<SeasonMembershipStatusSqlite>(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdx: index('idx_season_memberships_member_id').on(table.member_id),
  seasonIdx: index('idx_season_memberships_season_id').on(table.season_id),
}));

export const curlingIcePrivilegesSqlite = sqliteTable('curling_ice_privileges', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  season_id: integer('season_id')
    .notNull()
    .references(() => curlingSeasonsSqlite.id, { onDelete: 'cascade' }),
  session_id: integer('session_id')
    .notNull()
    .references(() => curlingSessionsSqlite.id, { onDelete: 'cascade' }),
  source_type: text('source_type').notNull().$type<IcePrivilegeSourceSqlite>(),
  source_registration_id: integer('source_registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  source_league_id: integer('source_league_id').references(() => leaguesSqlite.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('pending').$type<IcePrivilegeRowStatusSqlite>(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdx: index('idx_curling_ice_privileges_member_id').on(table.member_id),
}));

export const curlingSabbaticalSessionsSqlite = sqliteTable('curling_sabbatical_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sabbatical_id: integer('sabbatical_id')
    .notNull()
    .references(() => curlingLeagueSabbaticalsSqlite.id, { onDelete: 'cascade' }),
  league_id: integer('league_id')
    .notNull()
    .references(() => leaguesSqlite.id, { onDelete: 'restrict' }),
  registration_id: integer('registration_id').references(() => curlingRegistrationsSqlite.id, { onDelete: 'set null' }),
  fee_amount_minor: integer('fee_amount_minor').default(0).notNull(),
  payment_status: text('payment_status').notNull().default('unpaid'),
  starts_at: text('starts_at'),
  ends_at: text('ends_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  sabIdx: index('idx_curling_sabbatical_sessions_sabbatical_id').on(table.sabbatical_id),
}));

export const waitlistEntriesSqlite = sqliteTable('waitlist_entries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'cascade' }),
  waitlist_id: integer('waitlist_id')
    .notNull()
    .references(() => leagueWaitlistsSqlite.id, { onDelete: 'cascade' }),
  source_registration_id: integer('source_registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  team_roster_text: text('team_roster_text'),
  team_roster_placements: text('team_roster_placements'),
  position_sort_key: text('position_sort_key').notNull(),
  joined_at: text('joined_at').notNull(),
  decline_count: integer('decline_count').default(0).notNull(),
  /** Rank of this league on the registrant's priority list at submit. */
  priority_rank: integer('priority_rank'),
  /** How many leagues the registrant wants in total, snapshotted at submit. */
  desired_league_count: integer('desired_league_count'),
  status: text('status').notNull().default('active').$type<WaitlistEntryStatusSqlite>(),
  rolled_over_from_waitlist_entry_id: integer('rolled_over_from_waitlist_entry_id'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  waitlistIdx: index('idx_waitlist_entries_waitlist_id').on(table.waitlist_id),
  memberIdx: index('idx_waitlist_entries_member_id').on(table.member_id),
  statusIdx: index('idx_waitlist_entries_status').on(table.status),
  posIdx: index('idx_waitlist_entries_position_sort_key').on(table.position_sort_key),
  joinedIdx: index('idx_waitlist_entries_joined_at').on(table.joined_at),
  sourceRegIdx: index('idx_waitlist_entries_source_registration_id').on(table.source_registration_id),
  priorityRankIdx: index('idx_waitlist_entries_priority_rank').on(table.priority_rank),
  activeMemberWaitlistPartial: uniqueIndex('idx_waitlist_entries_active_member_waitlist').on(
    table.member_id,
    table.waitlist_id
  ).where(eq(table.status, 'active')),
}));

export const waitlistOffersSqlite = sqliteTable('waitlist_offers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  waitlist_entry_id: integer('waitlist_entry_id')
    .notNull()
    .references(() => waitlistEntriesSqlite.id, { onDelete: 'cascade' }),
  league_id: integer('league_id')
    .notNull()
    .references(() => leaguesSqlite.id, { onDelete: 'restrict' }),
  member_id: integer('member_id')
    .notNull()
    .references(() => membersSqlite.id, { onDelete: 'restrict' }),
  offer_type: text('offer_type').notNull().$type<WaitlistOfferKindSqlite>(),
  status: text('status').notNull().default('pending').$type<WaitlistOfferStatusSqlite>(),
  offered_at: text('offered_at').notNull(),
  expires_at: text('expires_at').notNull(),
  responded_at: text('responded_at'),
  response_source: text('response_source'),
  response_token: text('response_token'),
  offered_by_member_id: integer('offered_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  source_registration_id: integer('source_registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  payment_link_id: text('payment_link_id'),
  cancellation_reason: text('cancellation_reason'),
  staff_notes: text('staff_notes'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  entryIdx: index('idx_waitlist_offers_waitlist_entry_id').on(table.waitlist_entry_id),
  leagueIdx: index('idx_waitlist_offers_league_id').on(table.league_id),
  memberIdx: index('idx_waitlist_offers_member_id').on(table.member_id),
  statusIdx: index('idx_waitlist_offers_status').on(table.status),
  expiresIdx: index('idx_waitlist_offers_expires_at').on(table.expires_at),
  responseTokenIdx: uniqueIndex('idx_waitlist_offers_response_token').on(table.response_token),
}));

export const waitlistAuditEventsSqlite = sqliteTable('waitlist_audit_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  waitlist_entry_id: integer('waitlist_entry_id').references(() => waitlistEntriesSqlite.id, {
    onDelete: 'set null',
  }),
  league_id: integer('league_id').references(() => leaguesSqlite.id, { onDelete: 'set null' }),
  member_id: integer('member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  actor_member_id: integer('actor_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  source: text('source').notNull().$type<WaitlistAuditSourceSqlite>(),
  action: text('action').notNull().$type<WaitlistAuditActionSqlite>(),
  reason: text('reason'),
  before_json: text('before_json'),
  after_json: text('after_json'),
  metadata_json: text('metadata_json'),
  created_at: text('created_at').notNull(),
}, (table) => ({
  entryIdx: index('idx_waitlist_audit_events_waitlist_entry_id').on(table.waitlist_entry_id),
  leagueIdx: index('idx_waitlist_audit_events_league_id').on(table.league_id),
  memberIdx: index('idx_waitlist_audit_events_member_id').on(table.member_id),
  actorIdx: index('idx_waitlist_audit_events_actor_member_id').on(table.actor_member_id),
  createdIdx: index('idx_waitlist_audit_events_created_at').on(table.created_at),
  actionIdx: index('idx_waitlist_audit_events_action').on(table.action),
}));

export const registrationOutboundMessagesSqlite = sqliteTable('registration_outbound_messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  message_type: text('message_type').notNull().$type<RegistrationCommunicationMessageTypeSqlite>(),
  recipient_email: text('recipient_email').notNull(),
  recipient_member_id: integer('recipient_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  registration_id: integer('registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  waitlist_offer_id: integer('waitlist_offer_id').references(() => waitlistOffersSqlite.id, {
    onDelete: 'set null',
  }),
  waitlist_entry_id: integer('waitlist_entry_id').references(() => waitlistEntriesSqlite.id, {
    onDelete: 'set null',
  }),
  resend_of_message_id: integer('resend_of_message_id'),
  subject: text('subject').notNull(),
  html_body: text('html_body').notNull(),
  text_body: text('text_body').notNull(),
  payload_json: text('payload_json'),
  delivery_status: text('delivery_status').notNull().default('pending').$type<RegistrationCommunicationDeliveryStatusSqlite>(),
  provider_message_id: text('provider_message_id'),
  error_detail: text('error_detail'),
  sent_at: text('sent_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  regCreatedIdx: index('idx_registration_outbound_messages_registration_created').on(table.registration_id, table.created_at),
  offerIdx: index('idx_registration_outbound_messages_waitlist_offer').on(table.waitlist_offer_id),
  entryIdx: index('idx_registration_outbound_messages_waitlist_entry').on(table.waitlist_entry_id),
  recipientIdx: index('idx_registration_outbound_messages_recipient_member').on(table.recipient_member_id),
  statusIdx: index('idx_registration_outbound_messages_delivery_status').on(table.delivery_status),
  messageTypeIdx: index('idx_registration_outbound_messages_type').on(table.message_type),
}));

export const leagueDrawTimesSqlite = sqliteTable('league_draw_times', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  draw_time: text('draw_time').notNull(),
  /** Minutes before this regular draw that ice preparation begins. 0 means none. */
  ice_prep_minutes: integer('ice_prep_minutes').notNull().default(0),
}, (table) => ({
  leagueIdIdx: index('idx_league_draw_times_league_id').on(table.league_id),
}));

export const leagueExceptionsSqlite = sqliteTable('league_exceptions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  exception_date: text('exception_date').notNull(), // YYYY-MM-DD
}, (table) => ({
  leagueIdIdx: index('idx_league_exceptions_league_id').on(table.league_id),
  uniqueLeagueExceptionDate: uniqueIndex('league_exceptions_league_id_exception_date_unique').on(table.league_id, table.exception_date),
}));

export const sheetsSqlite = sqliteTable('sheets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  is_active: integer('is_active').default(1).notNull(),
  /** Preset key (`red`, `yellow`, `dark_blue`, `blue`, `green`) or `#RRGGBB`. */
  stone_color_1: text('stone_color_1').default('red').notNull(),
  /** Preset key (`red`, `yellow`, `dark_blue`, `blue`, `green`) or `#RRGGBB`. */
  stone_color_2: text('stone_color_2').default('yellow').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  uniqueName: uniqueIndex('sheets_name_unique').on(table.name),
  activeIdx: index('idx_sheets_is_active').on(table.is_active),
  sortIdx: index('idx_sheets_sort_order').on(table.sort_order),
}));

export const leagueExtraDrawsSqlite = sqliteTable('league_extra_draws', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  draw_date: text('draw_date').notNull(), // YYYY-MM-DD
  draw_time: text('draw_time').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_league_extra_draws_league_id').on(table.league_id),
  dateTimeIdx: index('idx_league_extra_draws_date_time').on(table.league_id, table.draw_date, table.draw_time),
  uniqueDraw: uniqueIndex('league_extra_draws_league_id_date_time_unique').on(
    table.league_id,
    table.draw_date,
    table.draw_time
  ),
}));

export const drawSheetAvailabilitySqlite = sqliteTable('draw_sheet_availability', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  draw_date: text('draw_date').notNull(),
  draw_time: text('draw_time').notNull(),
  sheet_id: integer('sheet_id').notNull().references(() => sheetsSqlite.id, { onDelete: 'cascade' }),
  is_available: integer('is_available').default(1).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_draw_sheet_availability_league_id').on(table.league_id),
  drawIdx: index('idx_draw_sheet_availability_draw').on(table.league_id, table.draw_date, table.draw_time),
  sheetIdx: index('idx_draw_sheet_availability_sheet_id').on(table.sheet_id),
  uniqueDrawSheet: uniqueIndex('draw_sheet_availability_unique').on(
    table.league_id,
    table.draw_date,
    table.draw_time,
    table.sheet_id
  ),
}));

export const leagueDivisionsSqlite = sqliteTable('league_divisions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  is_default: integer('is_default').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_league_divisions_league_id').on(table.league_id),
  sortIdx: index('idx_league_divisions_league_id_sort').on(table.league_id, table.sort_order),
  uniqueLeagueName: uniqueIndex('league_divisions_league_id_name_unique').on(table.league_id, table.name),
}));

export const leagueTeamsSqlite = sqliteTable('league_teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  division_id: integer('division_id').notNull().references(() => leagueDivisionsSqlite.id, { onDelete: 'cascade' }),
  name: text('name'),
  prefer_late_draw: integer('prefer_late_draw').default(0).notNull(),
  prefer_early_draw: integer('prefer_early_draw').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_league_teams_league_id').on(table.league_id),
  divisionIdIdx: index('idx_league_teams_division_id').on(table.division_id),
}));

export const gamesSqlite = sqliteTable('games', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  team1_id: integer('team1_id').notNull().references(() => leagueTeamsSqlite.id, { onDelete: 'restrict' }),
  team2_id: integer('team2_id').notNull().references(() => leagueTeamsSqlite.id, { onDelete: 'restrict' }),
  game_date: text('game_date'),
  game_time: text('game_time'),
  sheet_id: integer('sheet_id').references(() => sheetsSqlite.id, { onDelete: 'set null' }),
  status: text('status').default('unscheduled').notNull().$type<'scheduled' | 'unscheduled'>(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_games_league_id').on(table.league_id),
  team1Idx: index('idx_games_team1_id').on(table.team1_id),
  team2Idx: index('idx_games_team2_id').on(table.team2_id),
  sheetIdx: index('idx_games_sheet_id').on(table.sheet_id),
  leagueScheduleIdx: index('idx_games_league_date_time').on(table.league_id, table.game_date, table.game_time),
  sheetScheduleIdx: uniqueIndex('games_sheet_date_time_unique').on(table.sheet_id, table.game_date, table.game_time),
}));

export const leagueSettingsSqlite = sqliteTable('league_settings', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  head_to_head_first: integer('head_to_head_first').default(0).notNull(),
  result_labels: text('result_labels'), // JSON array of strings, e.g. ["Win/Loss", "Score"]
  collect_bye_requests: integer('collect_bye_requests').default(1).notNull(),
  points_possible_per_game: integer('points_possible_per_game'),
  rank_by_points_percentage: integer('rank_by_points_percentage').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_league_settings_league_id').on(table.league_id),
  uniqueLeague: uniqueIndex('league_settings_league_id_unique').on(table.league_id),
}));

export const teamByeRequestsSqlite = sqliteTable('team_bye_requests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  team_id: integer('team_id').notNull().references(() => leagueTeamsSqlite.id, { onDelete: 'cascade' }),
  draw_date: text('draw_date').notNull(),
  priority: integer('priority').notNull(),
  note: text('note'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  teamIdIdx: index('idx_team_bye_requests_team_id').on(table.team_id),
  drawDateIdx: index('idx_team_bye_requests_draw_date').on(table.draw_date),
}));

export const gameResultsSqlite = sqliteTable('game_results', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  game_id: integer('game_id').notNull().references(() => gamesSqlite.id, { onDelete: 'cascade' }),
  team_id: integer('team_id').notNull().references(() => leagueTeamsSqlite.id, { onDelete: 'cascade' }),
  result_order: integer('result_order').notNull(),
  value: integer('value').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  gameIdIdx: index('idx_game_results_game_id').on(table.game_id),
  teamIdIdx: index('idx_game_results_team_id').on(table.team_id),
  standingsIdx: index('idx_game_results_game_team').on(table.game_id, table.team_id),
}));

export const gameLineupsSqlite = sqliteTable('game_lineups', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  game_id: integer('game_id').notNull().references(() => gamesSqlite.id, { onDelete: 'cascade' }),
  team_id: integer('team_id').notNull().references(() => leagueTeamsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  role: text('role').notNull().$type<'lead' | 'second' | 'third' | 'fourth' | 'player1' | 'player2'>(),
  is_spare: integer('is_spare').default(0).notNull(),
  sparing_for_member_id: integer('sparing_for_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  gameIdIdx: index('idx_game_lineups_game_id').on(table.game_id),
  teamIdIdx: index('idx_game_lineups_team_id').on(table.team_id),
  memberIdIdx: index('idx_game_lineups_member_id').on(table.member_id),
  statsIdx: index('idx_game_lineups_member_stats').on(table.member_id),
}));

export const teamMembersSqlite = sqliteTable('team_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  team_id: integer('team_id').notNull().references(() => leagueTeamsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  role: text('role').notNull().$type<'lead' | 'second' | 'third' | 'fourth' | 'player1' | 'player2'>(),
  is_skip: integer('is_skip').default(0).notNull(),
  is_vice: integer('is_vice').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  teamIdIdx: index('idx_team_members_team_id').on(table.team_id),
  memberIdIdx: index('idx_team_members_member_id').on(table.member_id),
  uniqueTeamMember: uniqueIndex('team_members_team_id_member_id_unique').on(table.team_id, table.member_id),
}));

export const leagueMemberRolesSqlite = sqliteTable('league_member_roles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  league_id: integer('league_id').references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  role: text('role').notNull().$type<'league_manager' | 'league_administrator'>(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdIdx: index('idx_league_member_roles_member_id').on(table.member_id),
  leagueIdIdx: index('idx_league_member_roles_league_id').on(table.league_id),
  uniqueMemberLeagueRole: uniqueIndex('league_member_roles_member_id_league_id_role_unique').on(
    table.member_id,
    table.league_id,
    table.role
  ),
}));

export const leagueRosterSqlite = sqliteTable('league_roster', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  source_registration_id: integer('source_registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  placement_type: text('placement_type').$type<LeagueRosterPlacementTypeSqlite>(),
  is_temporary_sabbatical_fill: integer('is_temporary_sabbatical_fill').default(0).notNull(),
  related_sabbatical_id: integer('related_sabbatical_id').references(() => curlingLeagueSabbaticalsSqlite.id, {
    onDelete: 'set null',
  }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_league_roster_league_id').on(table.league_id),
  memberIdIdx: index('idx_league_roster_member_id').on(table.member_id),
  uniqueLeagueMember: uniqueIndex('league_roster_league_id_member_id_unique').on(table.league_id, table.member_id),
}));

/** TLINE points ledger for play-in based leagues; a member's effective points = sum of rows for the league. */
export const leagueEntryPointsSqlite = sqliteTable('league_entry_points', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  /** Points in half-point units (e.g. 39 = 19.5) to avoid floating point issues. */
  points_half: integer('points_half').default(0).notNull(),
  /** Whether this row marks the member as having played in the league's prior-season sessions (playdown losers get points but are not "returning"). */
  counts_as_returning: integer('counts_as_returning').default(0).notNull(),
  source: text('source').notNull().default('manual').$type<LeagueEntryPointsSourceSqlite>(),
  notes: text('notes'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_league_entry_points_league_id').on(table.league_id),
  memberIdIdx: index('idx_league_entry_points_member_id').on(table.member_id),
  leagueMemberIdx: index('idx_league_entry_points_league_member').on(table.league_id, table.member_id),
}));

/** Declared entry team for a play-in based league; persists across teammates' registrations. */
export const leagueEntryTeamsSqlite = sqliteTable('league_entry_teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  name: text('name'),
  status: text('status').notNull().default('pending').$type<LeagueEntryTeamStatusSqlite>(),
  created_from_registration_id: integer('created_from_registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  notes: text('notes'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  leagueIdIdx: index('idx_league_entry_teams_league_id').on(table.league_id),
  statusIdx: index('idx_league_entry_teams_status').on(table.status),
}));

export const leagueEntryTeamMembersSqlite = sqliteTable('league_entry_team_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  entry_team_id: integer('entry_team_id').notNull().references(() => leagueEntryTeamsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').references(() => membersSqlite.id, { onDelete: 'cascade' }),
  /** Free-text name for teammates without a member account yet (always 0 TLINE points). */
  pending_name: text('pending_name'),
  /** Set once this person submits their own registration naming this team. */
  source_registration_id: integer('source_registration_id').references(() => curlingRegistrationsSqlite.id, {
    onDelete: 'set null',
  }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  entryTeamIdx: index('idx_league_entry_team_members_entry_team_id').on(table.entry_team_id),
  memberIdx: index('idx_league_entry_team_members_member_id').on(table.member_id),
  uniqueTeamMember: uniqueIndex('league_entry_team_members_team_member_unique').on(table.entry_team_id, table.member_id),
}));

export const memberAvailabilitySqlite = sqliteTable('member_availability', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  league_id: integer('league_id').notNull().references(() => leaguesSqlite.id, { onDelete: 'cascade' }),
  available: integer('available').default(0).notNull(),
  can_skip: integer('can_skip').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdIdx: index('idx_member_availability_member_id').on(table.member_id),
  leagueIdIdx: index('idx_member_availability_league_id').on(table.league_id),
  uniqueMemberLeague: uniqueIndex('member_availability_member_id_league_id_unique').on(table.member_id, table.league_id),
}));

export const spareRequestsSqlite = sqliteTable('spare_requests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  requester_id: integer('requester_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  league_id: integer('league_id').references(() => leaguesSqlite.id, { onDelete: 'set null' }),
  game_id: integer('game_id').references(() => gamesSqlite.id, { onDelete: 'set null' }),
  requested_for_name: text('requested_for_name').notNull(),
  requested_for_member_id: integer('requested_for_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  game_date: text('game_date').notNull(),
  game_time: text('game_time').notNull(),
  position: text('position').$type<'lead' | 'second' | 'vice' | 'skip' | null>(),
  message: text('message'),
  request_type: text('request_type').notNull().$type<'public' | 'private'>(),
  status: text('status').default('open').notNull().$type<'open' | 'filled' | 'cancelled'>(),
  filled_by_member_id: integer('filled_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  cancelled_by_member_id: integer('cancelled_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  filled_at: text('filled_at'),
  notification_generation: integer('notification_generation').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
  notifications_sent_at: text('notifications_sent_at'),
  had_cancellation: integer('had_cancellation').default(0).notNull(),
  notification_status: text('notification_status').$type<'in_progress' | 'completed' | 'paused' | null>(),
  next_notification_at: text('next_notification_at'),
  notification_paused: integer('notification_paused').default(0).notNull(),
  all_invites_declined_notified: integer('all_invites_declined_notified').default(0).notNull(),
  /** When public requests become visible on member dashboards (after bye priority window when applicable). */
  public_listing_at: text('public_listing_at'),
  /** Notification processor that owns the queued sends. Null means the default (deployed) processor. */
  notification_processor_id: text('notification_processor_id'),
}, (table) => ({
  requesterIdIdx: index('idx_spare_requests_requester_id').on(table.requester_id),
  requestedForMemberIdIdx: index('idx_spare_requests_requested_for_member_id').on(table.requested_for_member_id),
  cancelledByMemberIdIdx: index('idx_spare_requests_cancelled_by_member_id').on(table.cancelled_by_member_id),
  leagueIdIdx: index('idx_spare_requests_league_id').on(table.league_id),
  gameIdIdx: index('idx_spare_requests_game_id').on(table.game_id),
  gameDateIdx: index('idx_spare_requests_game_date').on(table.game_date),
  statusIdx: index('idx_spare_requests_status').on(table.status),
}));

export const spareRequestInvitationsSqlite = sqliteTable('spare_request_invitations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  spare_request_id: integer('spare_request_id').notNull().references(() => spareRequestsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  declined_at: text('declined_at'),
  decline_comment: text('decline_comment'),
}, (table) => ({
  requestIdIdx: index('idx_spare_request_invitations_request_id').on(table.spare_request_id),
  memberIdIdx: index('idx_spare_request_invitations_member_id').on(table.member_id),
  uniqueRequestMember: uniqueIndex('spare_request_invitations_spare_request_id_member_id_unique').on(table.spare_request_id, table.member_id),
}));

export const spareRequestCcsSqlite = sqliteTable('spare_request_ccs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  spare_request_id: integer('spare_request_id').notNull().references(() => spareRequestsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  requestIdIdx: index('idx_spare_request_ccs_request_id').on(table.spare_request_id),
  memberIdIdx: index('idx_spare_request_ccs_member_id').on(table.member_id),
  uniqueRequestMember: uniqueIndex('spare_request_ccs_spare_request_id_member_id_unique').on(table.spare_request_id, table.member_id),
}));

export const spareResponsesSqlite = sqliteTable('spare_responses', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  spare_request_id: integer('spare_request_id').notNull().references(() => spareRequestsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  comment: text('comment'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  requestIdIdx: index('idx_spare_responses_request_id').on(table.spare_request_id),
  memberIdIdx: index('idx_spare_responses_member_id').on(table.member_id),
  uniqueRequestMember: uniqueIndex('spare_responses_spare_request_id_member_id_unique').on(table.spare_request_id, table.member_id),
}));

export const serverConfigSqlite = sqliteTable('server_config', {
  id: integer('id').primaryKey(),
  twilio_api_key_sid: text('twilio_api_key_sid'),
  twilio_api_key_secret: text('twilio_api_key_secret'),
  twilio_account_sid: text('twilio_account_sid'),
  twilio_campaign_sid: text('twilio_campaign_sid'),
  azure_connection_string: text('azure_connection_string'),
  azure_sender_email: text('azure_sender_email'),
  azure_sender_display_name: text('azure_sender_display_name'),
  dashboard_alert_title: text('dashboard_alert_title'),
  dashboard_alert_body: text('dashboard_alert_body'),
  dashboard_alert_expires_at: text('dashboard_alert_expires_at'),
  dashboard_alert_variant: text('dashboard_alert_variant'),
  dashboard_alert_icon: text('dashboard_alert_icon'),
  test_mode: integer('test_mode').default(0).notNull(),
  disable_email: integer('disable_email').default(0).notNull(),
  disable_sms: integer('disable_sms').default(0).notNull(),
  disable_user_login: integer('disable_user_login').default(0).notNull(),
  bypass_login_verification: integer('bypass_login_verification').default(0).notNull(),
  frontend_otel_enabled: integer('frontend_otel_enabled').default(1).notNull(),
  capture_frontend_logs: integer('capture_frontend_logs').default(1).notNull(),
  capture_backend_logs: integer('capture_backend_logs').default(1).notNull(),
  test_current_time: text('test_current_time'),
  notification_delay_seconds: integer('notification_delay_seconds').default(180).notNull(),
  spare_bye_priority_window_minutes: integer('spare_bye_priority_window_minutes').default(60).notNull(),
  spare_urgent_threshold_hours: integer('spare_urgent_threshold_hours').default(24).notNull(),
  spare_reissue_cooldown_hours: integer('spare_reissue_cooldown_hours').default(72).notNull(),
  session_token_ttl_minutes: integer('session_token_ttl_minutes').default(30).notNull(),
  refresh_token_ttl_days: integer('refresh_token_ttl_days').default(60).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

export const spareRequestNotificationQueueSqlite = sqliteTable('spare_request_notification_queue', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  spare_request_id: integer('spare_request_id').notNull().references(() => spareRequestsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  queue_order: integer('queue_order').notNull(),
  /** 1 = notified in the immediate bye-priority batch before the 1-hour wait. */
  is_bye_priority: integer('is_bye_priority').default(0).notNull(),
  /** 1 = at least one email/SMS delivery claim succeeded. */
  was_delivered: integer('was_delivered').default(0).notNull(),
  claimed_at: text('claimed_at'),
  notified_at: text('notified_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  requestIdIdx: index('idx_notification_queue_request_id').on(table.spare_request_id),
  orderIdx: index('idx_notification_queue_order').on(table.spare_request_id, table.queue_order),
  notifiedIdx: index('idx_notification_queue_notified').on(table.spare_request_id, table.notified_at),
  claimedIdx: index('idx_notification_queue_claimed').on(table.spare_request_id, table.claimed_at),
  uniqueRequestMember: uniqueIndex('spare_request_notification_queue_spare_request_id_member_id_unique').on(table.spare_request_id, table.member_id),
}));

export const spareRequestNotificationDeliveriesSqlite = sqliteTable('spare_request_notification_deliveries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  spare_request_id: integer('spare_request_id').notNull().references(() => spareRequestsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  notification_generation: integer('notification_generation').notNull(),
  channel: text('channel').notNull().$type<'email' | 'sms'>(),
  kind: text('kind').notNull(),
  claimed_at: text('claimed_at'),
  sent_at: text('sent_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  reqIdx: index('idx_spare_request_notification_deliveries_req').on(table.spare_request_id),
  memberIdx: index('idx_spare_request_notification_deliveries_member').on(table.member_id),
  claimedIdx: index('idx_spare_request_notification_deliveries_claimed').on(table.spare_request_id, table.claimed_at),
  sentIdx: index('idx_spare_request_notification_deliveries_sent').on(table.spare_request_id, table.sent_at),
  uniqueKey: uniqueIndex('spare_request_notification_deliveries_unique_key').on(
    table.spare_request_id,
    table.member_id,
    table.notification_generation,
    table.channel,
    table.kind
  ),
}));

export const feedbackSqlite = sqliteTable('feedback', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  category: text('category').notNull().$type<'suggestion' | 'problem' | 'question' | 'general'>(),
  body: text('body').notNull(),
  email: text('email'),
  member_id: integer('member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  page_path: text('page_path'),
  user_agent: text('user_agent'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  createdAtIdx: index('idx_feedback_created_at').on(table.created_at),
  memberIdIdx: index('idx_feedback_member_id').on(table.member_id),
  categoryIdx: index('idx_feedback_category').on(table.category),
}));

// Observability / analytics events (best-effort logging)
export const observabilityEventsSqlite = sqliteTable('observability_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_type: text('event_type').notNull(),
  member_id: integer('member_id'),
  related_id: integer('related_id'),
  meta: text('meta'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  createdAtIdx: index('idx_observability_events_created_at').on(table.created_at),
  eventTypeIdx: index('idx_observability_events_event_type').on(table.event_type),
  memberIdIdx: index('idx_observability_events_member_id').on(table.member_id),
}));

export const outboundEmailsSqlite = sqliteTable('outbound_emails', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  recipient_email: text('recipient_email').notNull(),
  recipient_name: text('recipient_name'),
  subject: text('subject').notNull(),
  html_body: text('html_body').notNull(),
  text_body: text('text_body'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  createdAtIdx: index('idx_outbound_emails_created_at').on(table.created_at),
}));

export const paymentOrdersSqlite = sqliteTable('payment_orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  order_token: text('order_token').notNull().unique(),
  provider: text('provider').notNull().$type<'stripe' | 'paypal' | 'square'>(),
  subject_type: text('subject_type').notNull().$type<
    'donation' | 'membership' | 'event_registration' | 'curling_registration'
  >(),
  subject_id: integer('subject_id'),
  amount_minor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('usd'),
  status: text('status')
    .notNull()
    .default('created')
    .$type<'created' | 'pending' | 'succeeded' | 'failed' | 'pending_refund' | 'refunded' | 'partially_refunded'>(),
  status_reason: text('status_reason'),
  provider_order_id: text('provider_order_id'),
  metadata: text('metadata'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  completed_at: text('completed_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  statusIdx: index('idx_payment_orders_status').on(table.status),
  subjectIdx: index('idx_payment_orders_subject').on(table.subject_type, table.subject_id),
  providerOrderIdx: uniqueIndex('payment_orders_provider_provider_order_id_unique').on(table.provider, table.provider_order_id),
}));

export const paymentTransactionsSqlite = sqliteTable('payment_transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  payment_order_id: integer('payment_order_id').notNull().references(() => paymentOrdersSqlite.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull().$type<'stripe' | 'paypal' | 'square'>(),
  provider_transaction_id: text('provider_transaction_id').notNull(),
  transaction_type: text('transaction_type').notNull().$type<'charge' | 'capture' | 'refund' | 'adjustment'>(),
  amount_minor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('usd'),
  fee_minor: integer('fee_minor'),
  status: text('status')
    .notNull()
    .default('pending')
    .$type<'created' | 'pending' | 'succeeded' | 'failed' | 'pending_refund' | 'refunded' | 'partially_refunded'>(),
  occurred_at: text('occurred_at'),
  metadata: text('metadata'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  orderIdx: index('idx_payment_transactions_order_id').on(table.payment_order_id),
  statusIdx: index('idx_payment_transactions_status').on(table.status),
  providerTxnIdx: uniqueIndex('payment_transactions_provider_transaction_id_unique').on(
    table.provider,
    table.provider_transaction_id
  ),
}));

export const paymentEventsSqlite = sqliteTable('payment_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  provider: text('provider').notNull().$type<'stripe' | 'paypal' | 'square'>(),
  provider_event_id: text('provider_event_id').notNull(),
  event_type: text('event_type').notNull(),
  payment_order_id: integer('payment_order_id').references(() => paymentOrdersSqlite.id, { onDelete: 'set null' }),
  processing_status: text('processing_status')
    .notNull()
    .default('received')
    .$type<'received' | 'processed' | 'ignored' | 'failed'>(),
  raw_payload: text('raw_payload').notNull(),
  received_at: text('received_at').default(sql`datetime('now')`).notNull(),
  processed_at: text('processed_at'),
}, (table) => ({
  providerEventIdx: uniqueIndex('payment_events_provider_event_unique').on(table.provider, table.provider_event_id),
  orderIdx: index('idx_payment_events_order_id').on(table.payment_order_id),
  statusIdx: index('idx_payment_events_processing_status').on(table.processing_status),
}));

export const refundsSqlite = sqliteTable('refunds', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  payment_order_id: integer('payment_order_id').notNull().references(() => paymentOrdersSqlite.id, { onDelete: 'cascade' }),
  payment_transaction_id: integer('payment_transaction_id').references(() => paymentTransactionsSqlite.id, { onDelete: 'set null' }),
  provider: text('provider').notNull().$type<'stripe' | 'paypal' | 'square'>(),
  amount_minor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('usd'),
  reason: text('reason'),
  status: text('status')
    .notNull()
    .default('requested')
    .$type<'requested' | 'approved' | 'rejected' | 'processing' | 'succeeded' | 'failed'>(),
  requested_by_member_id: integer('requested_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  approved_by_member_id: integer('approved_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  provider_refund_id: text('provider_refund_id'),
  provider_response: text('provider_response'),
  processed_at: text('processed_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  orderIdx: index('idx_refunds_order_id').on(table.payment_order_id),
  statusIdx: index('idx_refunds_status').on(table.status),
  providerRefundIdx: uniqueIndex('refunds_provider_refund_id_unique').on(table.provider, table.provider_refund_id),
}));

export const webhooksSqlite = sqliteTable('webhooks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_type: text('event_type').notNull(),
  destination_url: text('destination_url').notNull(),
  secret: text('secret').notNull(),
  enabled: integer('enabled').default(1).notNull(),
  payload_format: text('payload_format').default('json').notNull(),
  slack_text_template: text('slack_text_template'),
  description: text('description'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  eventTypeIdx: index('idx_webhooks_event_type').on(table.event_type),
  enabledIdx: index('idx_webhooks_enabled').on(table.enabled),
}));

export const webhookDeliveriesSqlite = sqliteTable('webhook_deliveries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  webhook_id: integer('webhook_id').notNull().references(() => webhooksSqlite.id, { onDelete: 'cascade' }),
  event_type: text('event_type').notNull(),
  payload: text('payload').notNull(),
  request_url: text('request_url').notNull(),
  response_status: integer('response_status'),
  success: integer('success').default(0).notNull(),
  error_message: text('error_message'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  webhookIdIdx: index('idx_webhook_deliveries_webhook_id').on(table.webhook_id),
  createdAtIdx: index('idx_webhook_deliveries_created_at').on(table.created_at),
}));

// Daily active users table (one row per member per day; duplicates ignored)
export const dailyActivitySqlite = sqliteTable('daily_activity', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  activity_date: text('activity_date').notNull(), // YYYY-MM-DD
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  uniqueMemberDay: uniqueIndex('daily_activity_member_id_activity_date_unique').on(table.member_id, table.activity_date),
  activityDateIdx: index('idx_daily_activity_activity_date').on(table.activity_date),
  memberIdIdx: index('idx_daily_activity_member_id').on(table.member_id),
}));

// Calendar events (direct entries)
export const calendarEventsSqlite = sqliteTable('calendar_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  source: text('source').default('direct').notNull().$type<'direct'>(),
  type_id: text('type_id').notNull(),
  title: text('title').notNull(),
  start_dt: text('start_dt').notNull(),
  end_dt: text('end_dt').notNull(),
  all_day: integer('all_day').default(0).notNull(),
  recurrence_rule: text('recurrence_rule'),
  parent_event_id: integer('parent_event_id'),
  recurrence_date: text('recurrence_date'),
  description: text('description'),
  article_id: integer('article_id'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  startDtIdx: index('idx_calendar_events_start_dt').on(table.start_dt),
  parentIdIdx: index('idx_calendar_events_parent_id').on(table.parent_event_id),
  recurrenceIdx: index('idx_calendar_events_recurrence_date').on(table.parent_event_id, table.recurrence_date),
}));

export const calendarEventLocationsSqlite = sqliteTable('calendar_event_locations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => calendarEventsSqlite.id, { onDelete: 'cascade' }),
  location_type: text('location_type').notNull().$type<'sheet' | 'warm-room' | 'exterior' | 'offsite' | 'virtual'>(),
  sheet_id: integer('sheet_id').references(() => sheetsSqlite.id, { onDelete: 'cascade' }),
}, (table) => ({
  eventIdIdx: index('idx_calendar_event_locations_event_id').on(table.event_id),
}));

export const calendarEventExceptionsSqlite = sqliteTable('calendar_event_exceptions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  parent_event_id: integer('parent_event_id').notNull().references(() => calendarEventsSqlite.id, { onDelete: 'cascade' }),
  exception_date: text('exception_date').notNull(),
}, (table) => ({
  parentIdIdx: index('idx_calendar_event_exceptions_parent_id').on(table.parent_event_id),
  uniqueParentDate: uniqueIndex('calendar_event_exceptions_parent_date_unique').on(table.parent_event_id, table.exception_date),
}));

export const iceBookingsSqlite = sqliteTable('ice_bookings', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  sheet_id: integer('sheet_id').notNull().references(() => sheetsSqlite.id, { onDelete: 'cascade' }),
  start_dt: text('start_dt').notNull(),
  end_dt: text('end_dt').notNull(),
  purpose: text('purpose')
    .notNull()
    .$type<'practice' | 'makeup_game' | 'guests_new' | 'guests_experienced' | 'other'>(),
  purpose_other: text('purpose_other'),
  guest_names: text('guest_names'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdx: index('idx_ice_bookings_member_id').on(table.member_id),
  sheetIdx: index('idx_ice_bookings_sheet_id').on(table.sheet_id),
  rangeIdx: index('idx_ice_bookings_sheet_range').on(table.sheet_id, table.start_dt, table.end_dt),
}));

// Articles (Markdown or HTML content, public pages)
export const articlesSqlite = sqliteTable('articles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  content_type: text('content_type').default('markdown').notNull(),
  content: text('content').notNull(),
  snippet: text('snippet'),
  featured: integer('featured').default(0).notNull(),
  featured_sort_order: integer('featured_sort_order').default(0).notNull(),
  published_at: text('published_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
}, (table) => ({
  slugIdx: index('idx_articles_slug').on(table.slug),
  featuredIdx: index('idx_articles_featured').on(table.featured),
  publishedIdx: index('idx_articles_published_at').on(table.published_at),
}));

export const articleVersionsSqlite = sqliteTable('article_versions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  article_id: integer('article_id').notNull().references(() => articlesSqlite.id, { onDelete: 'cascade' }),
  version_number: integer('version_number').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  content_type: text('content_type').default('markdown').notNull(),
  content: text('content').notNull(),
  revision_note: text('revision_note'),
  is_small_edit: integer('is_small_edit').default(0).notNull(),
  snippet: text('snippet'),
  featured: integer('featured').default(0).notNull(),
  published_at: text('published_at'),
  saved_by_member_id: integer('saved_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  articleIdx: index('idx_article_versions_article_id').on(table.article_id),
  articleVersionUnique: uniqueIndex('article_versions_article_id_version_number_unique').on(table.article_id, table.version_number),
  createdIdx: index('idx_article_versions_created_at').on(table.created_at),
}));

// Site config (club branding, contact - public-facing)
export const siteConfigSqlite = sqliteTable('site_config', {
  id: integer('id').primaryKey(),
  club_name: text('club_name'),
  logo_url: text('logo_url'),
  wordmark_url: text('wordmark_url'),
  contact_email: text('contact_email'),
  contact_phone: text('contact_phone'),
  physical_address_line1: text('physical_address_line1'),
  physical_address_line2: text('physical_address_line2'),
  mailing_address_line1: text('mailing_address_line1'),
  mailing_address_line2: text('mailing_address_line2'),
  footer_markdown: text('footer_markdown'),
  hero_badge: text('hero_badge'),
  hero_title: text('hero_title'),
  hero_subtitle: text('hero_subtitle'),
  announcement_markdown: text('announcement_markdown'),
  announcement_expires_at: text('announcement_expires_at'),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

/** Singleton (id=1): facility building access code + member-facing instructions. */
export const buildingAccessConfigSqlite = sqliteTable('building_access_config', {
  id: integer('id').primaryKey(),
  access_code: text('access_code').default('').notNull(),
  content_type: text('content_type').default('markdown').notNull(), // 'markdown' | 'html'
  content: text('content').default('').notNull(),
  updated_by_member_id: integer('updated_by_member_id').references(() => membersSqlite.id, {
    onDelete: 'set null',
  }),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

// Club curling stones: identity, position history, and running-surface maintenance (public data)
export const curlingStonesSqlite = sqliteTable('curling_stones', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  wcf_registration_number: text('wcf_registration_number').notNull(),
  al_serial_number: text('al_serial_number').notNull(),
  notes: text('notes'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  uniqueWcf: uniqueIndex('curling_stones_wcf_registration_number_unique').on(table.wcf_registration_number),
  uniqueAl: uniqueIndex('curling_stones_al_serial_number_unique').on(table.al_serial_number),
}));

/** Append-only; a stone's current placement is its latest row by (effective_date, id). */
export const curlingStonePlacementsSqlite = sqliteTable('curling_stone_placements', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  stone_id: integer('stone_id').notNull().references(() => curlingStonesSqlite.id, { onDelete: 'cascade' }),
  sheet: text('sheet'), // 'A' | 'B' | 'C' | 'D'; null for spares and unassigned stones
  color: text('color'), // 'red' | 'yellow'; null for unassigned stones
  rock_number: integer('rock_number'), // 1-8; null for spares and unassigned stones
  side: text('side').notNull(), // 'A' | 'B' running surface in play
  effective_date: text('effective_date').notNull(), // YYYY-MM-DD
  change_type: text('change_type').notNull(), // 'added' | 'moved' | 'swapped' | 'rotated' | 'flipped'
  related_stone_id: integer('related_stone_id').references(() => curlingStonesSqlite.id, { onDelete: 'set null' }),
  notes: text('notes'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  stoneIdx: index('idx_curling_stone_placements_stone_id').on(table.stone_id, table.effective_date),
}));

export const curlingStoneMaintenanceSqlite = sqliteTable('curling_stone_maintenance', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  stone_id: integer('stone_id').notNull().references(() => curlingStonesSqlite.id, { onDelete: 'cascade' }),
  activity_type: text('activity_type').notNull(), // 'texturing' | 'band_narrowing' | 'imprinting'
  side: text('side').notNull(), // 'A' | 'B'
  performed_on: text('performed_on').notNull(), // YYYY-MM-DD
  passes: integer('passes'),
  rotations: integer('rotations'),
  sandpaper_grit: integer('sandpaper_grit'), // 60 | 80 | 100
  sandpaper_condition: text('sandpaper_condition'), // 'new' | 'used_once' | 'used_twice'
  band_width_1_mm: real('band_width_1_mm'),
  band_width_2_mm: real('band_width_2_mm'),
  band_width_3_mm: real('band_width_3_mm'),
  band_width_4_mm: real('band_width_4_mm'),
  comments: text('comments'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  stoneIdx: index('idx_curling_stone_maintenance_stone_id').on(table.stone_id, table.performed_on),
}));

// Public contact form recipient categories (contact page + article links)
export const publicContactRecipientsSqlite = sqliteTable('public_contact_recipients', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  label: text('label').notNull(),
  email: text('email').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  is_active: integer('is_active').default(1).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  slugIdx: index('idx_public_contact_recipients_slug').on(table.slug),
  sortIdx: index('idx_public_contact_recipients_sort_order').on(table.sort_order),
}));

/** Global member dashboard section order, visibility, and per-section config. */
export const dashboardSectionsSqlite = sqliteTable('dashboard_sections', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  key: text('key').notNull().unique(),
  label: text('label').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  is_enabled: integer('is_enabled').default(1).notNull(),
  config_json: text('config_json').default('{}').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  keyIdx: index('idx_dashboard_sections_key').on(table.key),
  sortIdx: index('idx_dashboard_sections_sort_order').on(table.sort_order),
}));

// Public mailing list sign-up pages (Mautic segment connections)
export const mailingListsSqlite = sqliteTable('mailing_lists', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  mautic_segment_id: integer('mautic_segment_id').notNull(),
  mautic_welcome_email_id: integer('mautic_welcome_email_id'),
  comments_recipient_email: text('comments_recipient_email'),
  name: text('name').notNull(),
  description: text('description').notNull(),
  include_questions_comments: integer('include_questions_comments').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  slugIdx: index('idx_mailing_lists_slug').on(table.slug),
}));

/** Singleton row (id = 1) tracking the last admin-triggered Mautic membership segment sync. */
export const mauticMembershipSyncStatusSqlite = sqliteTable('mautic_membership_sync_status', {
  id: integer('id').primaryKey(),
  last_run_at: text('last_run_at'),
  last_run_status: text('last_run_status').$type<'success' | 'partial' | 'error'>(),
  last_run_summary: text('last_run_summary'),
  last_run_triggered_by_member_id: integer('last_run_triggered_by_member_id').references(
    () => membersSqlite.id,
    { onDelete: 'set null' },
  ),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

// Showcase images for homepage (URLs only)
export const showcaseImagesSqlite = sqliteTable('showcase_images', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  url: text('url').notNull(),
  caption: text('caption'),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  sortIdx: index('idx_showcase_images_sort_order').on(table.sort_order),
}));

// Short permalinks → redirect to internal or external URLs (/go/:slug)
export const permalinksSqlite = sqliteTable('permalinks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  label: text('label'),
  notes: text('notes'),
  destination_url: text('destination_url').notNull(),
  destination_may_change: integer('destination_may_change').default(0).notNull(),
  /** YOURLS (or other) pre-migration click total; added to totalHits and uniqueVisitors in admin stats. */
  legacy_click_count: integer('legacy_click_count').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  slugIdx: index('idx_permalinks_slug').on(table.slug),
}));

export const permalinkHitsSqlite = sqliteTable('permalink_hits', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  permalink_id: integer('permalink_id').notNull().references(() => permalinksSqlite.id, { onDelete: 'cascade' }),
  occurred_at: text('occurred_at').default(sql`datetime('now')`).notNull(),
  visitor_id: text('visitor_id').notNull(),
  member_id: integer('member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  referrer_domain: text('referrer_domain'),
}, (table) => ({
  permalinkIdx: index('idx_permalink_hits_permalink_id').on(table.permalink_id),
  occurredIdx: index('idx_permalink_hits_occurred_at').on(table.occurred_at),
}));

// Menu items for dynamic navigation (hierarchical)
export const menuItemsSqlite = sqliteTable('menu_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  menu_type: text('menu_type').default('navbar').notNull(),
  parent_id: integer('parent_id'),
  label: text('label').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  link_type: text('link_type').$type<'internal' | 'external' | 'separator'>(),
  url: text('url'),
  open_in_new_tab: integer('open_in_new_tab').default(0).notNull(),
  article_id: integer('article_id').references(() => articlesSqlite.id, { onDelete: 'set null' }),
  use_article_title_for_label: integer('use_article_title_for_label').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  menuTypeIdx: index('idx_menu_items_menu_type').on(table.menu_type),
  parentIdIdx: index('idx_menu_items_parent_id').on(table.parent_id),
  sortOrderIdx: index('idx_menu_items_sort_order').on(table.sort_order),
  articleIdIdx: index('idx_menu_items_article_id').on(table.article_id),
}));

export const filesSqlite = sqliteTable('files', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  storage_key: text('storage_key').notNull().unique(),
  original_filename: text('original_filename').notNull(),
  display_name: text('display_name'),
  description: text('description'),
  mime_type: text('mime_type').notNull(),
  byte_size: integer('byte_size').notNull(),
  visibility: text('visibility').default('public').notNull().$type<'public' | 'authenticated'>(),
  checksum_sha256: text('checksum_sha256'),
  thumbnail_storage_key: text('thumbnail_storage_key'),
  thumbnail_mime_type: text('thumbnail_mime_type'),
  thumbnail_byte_size: integer('thumbnail_byte_size'),
  thumbnail_checksum_sha256: text('thumbnail_checksum_sha256'),
  uploaded_by_member_id: integer('uploaded_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  suspected_orphan: integer('suspected_orphan').default(0).notNull(),
  last_referenced_at: text('last_referenced_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  storageKeyIdx: uniqueIndex('files_storage_key_unique').on(table.storage_key),
  visibilityIdx: index('idx_files_visibility').on(table.visibility),
  uploadedByIdx: index('idx_files_uploaded_by_member_id').on(table.uploaded_by_member_id),
  createdAtIdx: index('idx_files_created_at').on(table.created_at),
  suspectedOrphanIdx: index('idx_files_suspected_orphan').on(table.suspected_orphan),
}));

export const sponsorshipLevelsSqlite = sqliteTable('sponsorship_levels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  amount: integer('amount').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  sortIdx: index('idx_sponsorship_levels_sort_order').on(table.sort_order),
  uniqueName: uniqueIndex('sponsorship_levels_name_unique').on(table.name),
}));

export const sponsorsSqlite = sqliteTable('sponsors', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  website_url: text('website_url').notNull(),
  logo_file_id: integer('logo_file_id').references(() => filesSqlite.id, { onDelete: 'set null' }),
  contact_name: text('contact_name'),
  contact_email: text('contact_email'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  nameIdx: index('idx_sponsors_name').on(table.name),
}));

export const sponsorshipsSqlite = sqliteTable('sponsorships', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sponsor_id: integer('sponsor_id').notNull().references(() => sponsorsSqlite.id, { onDelete: 'cascade' }),
  sponsorship_level_id: integer('sponsorship_level_id').notNull().references(() => sponsorshipLevelsSqlite.id, { onDelete: 'restrict' }),
  start_date: text('start_date'),
  end_date: text('end_date'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  sponsorIdx: index('idx_sponsorships_sponsor_id').on(table.sponsor_id),
  levelIdx: index('idx_sponsorships_sponsorship_level_id').on(table.sponsorship_level_id),
  datesIdx: index('idx_sponsorships_dates').on(table.start_date, table.end_date),
}));

export const governanceSettingsSqlite = sqliteTable('governance_settings', {
  id: integer('id').primaryKey(),
  fiscal_year_start_mmdd: text('fiscal_year_start_mmdd').notNull(), // MM-DD
  board_turnover_mmdd: text('board_turnover_mmdd').notNull(), // MM-DD
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

export const governanceBoardMembersSqlite = sqliteTable('governance_board_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  public_email: text('public_email'),
  first_fiscal_year: integer('first_fiscal_year').notNull(),
  last_fiscal_year: integer('last_fiscal_year').notNull(),
  manual_inactive: integer('manual_inactive').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdx: index('idx_governance_board_members_member_id').on(table.member_id),
  uniqueMember: uniqueIndex('governance_board_members_member_id_unique').on(table.member_id),
}));

export const governanceCommitteesSqlite = sqliteTable('governance_committees', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  contact_info: text('contact_info'),
  responsibilities: text('responsibilities'),
  board_liaison_board_member_id: integer('board_liaison_board_member_id').references(
    () => governanceBoardMembersSqlite.id,
    { onDelete: 'set null' }
  ),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  uniqueName: uniqueIndex('governance_committees_name_unique').on(table.name),
  liaisonIdx: index('idx_governance_committees_liaison_id').on(table.board_liaison_board_member_id),
  sortIdx: index('idx_governance_committees_sort_order').on(table.sort_order),
}));

export const governanceCommitteeChairsSqlite = sqliteTable('governance_committee_chairs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  committee_id: integer('committee_id').notNull().references(() => governanceCommitteesSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  public_email: text('public_email'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  committeeIdx: index('idx_governance_committee_chairs_committee_id').on(table.committee_id),
  memberIdx: index('idx_governance_committee_chairs_member_id').on(table.member_id),
  uniqueCommitteeMember: uniqueIndex('governance_committee_chairs_committee_id_member_id_unique').on(
    table.committee_id,
    table.member_id
  ),
}));

export const governanceBoardMemberCommitteesSqlite = sqliteTable('governance_board_member_committees', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  board_member_id: integer('board_member_id').notNull().references(() => governanceBoardMembersSqlite.id, { onDelete: 'cascade' }),
  committee_id: integer('committee_id').notNull().references(() => governanceCommitteesSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  boardMemberIdx: index('idx_governance_board_member_committees_board_member_id').on(table.board_member_id),
  committeeIdx: index('idx_governance_board_member_committees_committee_id').on(table.committee_id),
  uniqueBoardMemberCommittee: uniqueIndex('governance_board_member_committees_board_member_id_committee_id_unique').on(
    table.board_member_id,
    table.committee_id
  ),
}));

export const governanceOfficersSqlite = sqliteTable('governance_officers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  position: text('position').notNull().$type<'president' | 'vice_president' | 'treasurer' | 'secretary'>(),
  board_member_id: integer('board_member_id').notNull().references(() => governanceBoardMembersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  uniquePosition: uniqueIndex('governance_officers_position_unique').on(table.position),
  uniqueBoardMember: uniqueIndex('governance_officers_board_member_id_unique').on(table.board_member_id),
  boardMemberIdx: index('idx_governance_officers_board_member_id').on(table.board_member_id),
}));

/** Club board / AGM meeting minutes (date + document link + optional comment). */
export const boardMeetingMinutesSqlite = sqliteTable('board_meeting_minutes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  meeting_date: text('meeting_date').notNull(), // YYYY-MM-DD
  document_url: text('document_url').notNull(),
  comment: text('comment'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, {
    onDelete: 'set null',
  }),
  updated_by_member_id: integer('updated_by_member_id').references(() => membersSqlite.id, {
    onDelete: 'set null',
  }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  meetingDateIdx: index('idx_board_meeting_minutes_meeting_date').on(table.meeting_date),
  documentUrlUnique: uniqueIndex('board_meeting_minutes_document_url_unique').on(table.document_url),
}));

// ========== Events System (SQLite) ==========

export type EventVisibility = 'public' | 'active_members' | 'ice_members';
export type EventRegistrationStatus = 'confirmed' | 'pending_payment' | 'waitlisted' | 'cancelled';
export type EventWaitlistOfferStatus = 'pending' | 'accepted' | 'declined' | 'superseded';
export type EventWaitlistOfferDeclinedBy = 'registrant' | 'manager';
export type EventFieldType =
  | 'text'
  | 'number'
  | 'checkbox'
  | 'checkbox_list'
  | 'dropdown'
  | 'radio'
  | 'subheading'
  | 'preset_phone'
  | 'preset_address'
  | 'preset_team_name'
  | 'preset_team_four'
  | 'preset_team_doubles'
  | 'preset_dob'
  | 'preset_bonspiel_comments'
  | 'preset_dietary_restrictions';
export type EventFieldScope = 'group' | 'individual';

export const eventCategoriesSqlite = sqliteTable('event_categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  slugIdx: uniqueIndex('event_categories_slug_unique').on(table.slug),
}));

/** Named group of events between which registrations may move (linked sessions). */
export const eventTransferGroupsSqlite = sqliteTable('event_transfer_groups', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
});

export const eventsSqlite = sqliteTable('events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  article_id: integer('article_id').references(() => articlesSqlite.id, { onDelete: 'set null' }),
  image_file_id: integer('image_file_id').references(() => filesSqlite.id, { onDelete: 'set null' }),
  visibility: text('visibility').default('public').notNull().$type<EventVisibility>(),
  published: integer('published').default(0).notNull(),
  /** When 1, the event is featured on the public homepage. */
  featured: integer('featured').default(0).notNull(),
  featured_sort_order: integer('featured_sort_order').default(0).notNull(),
  capacity: integer('capacity'),
  fee_minor: integer('fee_minor').default(0).notNull(),
  /** When set, logged-in members pay this per-person amount instead of fee_minor. */
  member_fee_minor: integer('member_fee_minor'),
  currency: text('currency').default('usd').notNull(),
  registration_start: text('registration_start'),
  registration_cutoff: text('registration_cutoff'),
  cancellation_cutoff: text('cancellation_cutoff'),
  allow_group_registration: integer('allow_group_registration').default(0).notNull(),
  max_group_size: integer('max_group_size'),
  enable_waitlist: integer('enable_waitlist').default(1).notNull(),
  /** Optional public registration form label overrides for built-in contact fields. */
  contact_first_name_label: text('contact_first_name_label'),
  contact_last_name_label: text('contact_last_name_label'),
  contact_email_label: text('contact_email_label'),
  /** JSON array of event type ids (e.g. no-experience-necessary, juniors, bonspiel). Empty allowed. */
  calendar_type_ids: text('calendar_type_ids').default('[]').notNull(),
  /** Fours/doubles when bonspiel is among calendar_type_ids; otherwise null. */
  tournament_format: text('tournament_format'),
  /**
   * Bonspiel lineup source. `registrant` builds teams from registration data.
   * `coordinator` stores teams separately and assigns confirmed registrants.
   * Null when the event is not a bonspiel.
   */
  team_management: text('team_management'),
  /** When 1, bonspiel team list is shown on the public event page (when type is bonspiel). */
  tournament_teams_published: integer('tournament_teams_published').default(0).notNull(),
  /** When 1, bonspiel draw is shown on the public event page (when type is bonspiel). */
  tournament_draw_published: integer('tournament_draw_published').default(0).notNull(),
  /** Versioned bonspiel bracket/draw graph JSON (see eventTournamentDrawSchema). */
  tournament_draw_json: text('tournament_draw_json'),
  terms_article_id: integer('terms_article_id').references(() => articlesSqlite.id, { onDelete: 'set null' }),
  /** Square/QuickBooks line item name for event registration checkout; falls back to a generated label when unset. */
  payment_item_name: text('payment_item_name'),
  /** Email address for event inquiries and operational contact. */
  point_of_contact: text('point_of_contact').notNull(),
  /** When set, registrations may move to other events in the same transfer group. */
  transfer_group_id: integer('transfer_group_id').references(() => eventTransferGroupsSqlite.id, { onDelete: 'set null' }),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  /** When set, the event is archived (soft-deleted) and hidden from normal listings. */
  archived_at: text('archived_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  slugIdx: uniqueIndex('events_slug_unique').on(table.slug),
  publishedIdx: index('idx_events_published').on(table.published),
  featuredIdx: index('idx_events_featured').on(table.featured),
  visibilityIdx: index('idx_events_visibility').on(table.visibility),
  archivedAtIdx: index('idx_events_archived_at').on(table.archived_at),
  transferGroupIdx: index('idx_events_transfer_group_id').on(table.transfer_group_id),
}));
export const eventTimespansSqlite = sqliteTable('event_timespans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  start_dt: text('start_dt').notNull(),
  end_dt: text('end_dt').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
}, (table) => ({
  eventIdx: index('idx_event_timespans_event_id').on(table.event_id),
  startIdx: index('idx_event_timespans_start_dt').on(table.start_dt),
}));

export const eventLocationsSqlite = sqliteTable('event_locations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  location_type: text('location_type').notNull().$type<'sheet' | 'warm-room' | 'exterior' | 'offsite' | 'virtual'>(),
  sheet_id: integer('sheet_id').references(() => sheetsSqlite.id, { onDelete: 'cascade' }),
}, (table) => ({
  eventIdx: index('idx_event_locations_event_id').on(table.event_id),
}));

export const eventCategoryAssignmentsSqlite = sqliteTable('event_category_assignments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  category_id: integer('category_id').notNull().references(() => eventCategoriesSqlite.id, { onDelete: 'cascade' }),
}, (table) => ({
  eventIdx: index('idx_event_category_assignments_event_id').on(table.event_id),
  categoryIdx: index('idx_event_category_assignments_category_id').on(table.category_id),
  uniqueAssignment: uniqueIndex('event_category_assignments_event_category_unique').on(table.event_id, table.category_id),
}));

export const eventOwnersSqlite = sqliteTable('event_owners', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  eventIdx: index('idx_event_owners_event_id').on(table.event_id),
  memberIdx: index('idx_event_owners_member_id').on(table.member_id),
  uniqueOwner: uniqueIndex('event_owners_event_member_unique').on(table.event_id, table.member_id),
}));

export const eventRegistrationFieldsSqlite = sqliteTable('event_registration_fields', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  /** Stable identity across linked/duplicated events for registration value remapping. */
  field_key: text('field_key').notNull(),
  label: text('label').notNull(),
  field_type: text('field_type').notNull().$type<EventFieldType>(),
  scope: text('scope').default('group').notNull().$type<EventFieldScope>(),
  required: integer('required').default(0).notNull(),
  options: text('options'),
  sort_order: integer('sort_order').default(0).notNull(),
}, (table) => ({
  eventIdx: index('idx_event_registration_fields_event_id').on(table.event_id),
  eventFieldKeyIdx: uniqueIndex('event_registration_fields_event_field_key_unique').on(table.event_id, table.field_key),
}));
export const eventRegistrationsSqlite = sqliteTable('event_registrations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  contact_name: text('contact_name').notNull(),
  contact_email: text('contact_email').notNull(),
  status: text('status').default('pending_payment').notNull().$type<EventRegistrationStatus>(),
  group_size: integer('group_size').default(1).notNull(),
  payment_order_id: integer('payment_order_id'),
  special_link_id: integer('special_link_id'),
  waitlist_position: integer('waitlist_position'),
  access_token: text('access_token'),
  registered_at: text('registered_at').default(sql`datetime('now')`).notNull(),
  cancelled_at: text('cancelled_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  eventIdx: index('idx_event_registrations_event_id').on(table.event_id),
  memberIdx: index('idx_event_registrations_member_id').on(table.member_id),
  statusIdx: index('idx_event_registrations_status').on(table.status),
  accessTokenIdx: uniqueIndex('event_registrations_access_token_unique').on(table.access_token),
}));

export const eventWaitlistOffersSqlite = sqliteTable('event_waitlist_offers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  registration_id: integer('registration_id').notNull().references(() => eventRegistrationsSqlite.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('pending').$type<EventWaitlistOfferStatus>(),
  declined_by: text('declined_by').$type<EventWaitlistOfferDeclinedBy>(),
  respond_by_days: integer('respond_by_days').notNull(),
  expires_at: text('expires_at').notNull(),
  response_token: text('response_token').notNull(),
  payment_order_id: integer('payment_order_id'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  resolved_at: text('resolved_at'),
}, (table) => ({
  eventIdx: index('idx_event_waitlist_offers_event_id').on(table.event_id),
  registrationIdx: index('idx_event_waitlist_offers_registration_id').on(table.registration_id),
  statusIdx: index('idx_event_waitlist_offers_status').on(table.status),
  expiresIdx: index('idx_event_waitlist_offers_expires_at').on(table.expires_at),
  responseTokenIdx: uniqueIndex('idx_event_waitlist_offers_response_token').on(table.response_token),
}));

export const eventRegistrationMembersSqlite = sqliteTable('event_registration_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  registration_id: integer('registration_id').notNull().references(() => eventRegistrationsSqlite.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  email: text('email'),
  sort_order: integer('sort_order').default(0).notNull(),
}, (table) => ({
  registrationIdx: index('idx_event_registration_members_registration_id').on(table.registration_id),
}));

export const eventRegistrationFieldValuesSqlite = sqliteTable('event_registration_field_values', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  registration_id: integer('registration_id').notNull().references(() => eventRegistrationsSqlite.id, { onDelete: 'cascade' }),
  field_id: integer('field_id').notNull().references(() => eventRegistrationFieldsSqlite.id, { onDelete: 'cascade' }),
  registration_member_id: integer('registration_member_id').references(() => eventRegistrationMembersSqlite.id, { onDelete: 'cascade' }),
  value: text('value'),
}, (table) => ({
  registrationIdx: index('idx_event_reg_field_values_registration_id').on(table.registration_id),
  fieldIdx: index('idx_event_reg_field_values_field_id').on(table.field_id),
}));

export const eventSpecialLinksSqlite = sqliteTable('event_special_links', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  label: text('label'),
  override_fee_minor: integer('override_fee_minor'),
  max_group_size: integer('max_group_size'),
  bypass_capacity: integer('bypass_capacity').default(0).notNull(),
  ignore_registration_dates: integer('ignore_registration_dates').default(0).notNull(),
  used: integer('used').default(0).notNull(),
  invalidated: integer('invalidated').default(0).notNull(),
  used_by_registration_id: integer('used_by_registration_id').references(() => eventRegistrationsSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  eventIdx: index('idx_event_special_links_event_id').on(table.event_id),
  tokenIdx: uniqueIndex('event_special_links_token_unique').on(table.token),
}));

/** Staff-built bonspiel team. Used when events.team_management is `coordinator`. */
export const eventCoordinatorTeamsSqlite = sqliteTable('event_coordinator_teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  event_id: integer('event_id').notNull().references(() => eventsSqlite.id, { onDelete: 'cascade' }),
  team_name: text('team_name').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  eventIdx: index('idx_event_coordinator_teams_event_id').on(table.event_id),
}));

/** One lineup position on a coordinator-built team. Null registration_id is a vacant spot. */
export const eventCoordinatorTeamSlotsSqlite = sqliteTable('event_coordinator_team_slots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  team_id: integer('team_id').notNull().references(() => eventCoordinatorTeamsSqlite.id, { onDelete: 'cascade' }),
  slot_code: text('slot_code').notNull(),
  registration_id: integer('registration_id').references(() => eventRegistrationsSqlite.id, { onDelete: 'set null' }),
}, (table) => ({
  teamIdx: index('idx_event_coordinator_team_slots_team_id').on(table.team_id),
  registrationIdx: index('idx_event_coordinator_team_slots_registration_id').on(table.registration_id),
  teamSlotUnique: uniqueIndex('event_coordinator_team_slots_team_slot_unique').on(table.team_id, table.slot_code),
  registrationUnique: uniqueIndex('event_coordinator_team_slots_registration_unique').on(table.registration_id),
}));

export type VolunteerSignupStatus = 'confirmed' | 'cancelled';

export type ExpenseReportKind = 'expense' | 'mileage';
export type ExpenseReportStatus = 'pending_review' | 'processing' | 'approved' | 'complete';
export type ExpenseFromKind = 'home' | 'other';
export type ExpenseToKind = 'club' | 'other';
export type ExpenseTripPurpose =
  | 'bar'
  | 'bonspiel'
  | 'building_maintenance'
  | 'ice_maintenance'
  | 'instruction'
  | 'rental'
  | 'supply_pickup_delivery'
  | 'other';
export type ExpenseReceiptCurrency = 'usd' | 'cad' | 'other';
export type ExpenseDocumentType = 'receipt' | 'invoice' | 'other_supporting_evidence';

export const volunteerProgramsSqlite = sqliteTable('volunteer_programs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  description: text('description'),
  point_of_contact: text('point_of_contact').notNull(),
  location: text('location'),
  start_date: text('start_date'), // YYYY-MM-DD, optional — used to auto-fill shift dates
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  published: integer('published').default(0).notNull(),
  /** Hidden from sign-up lists. Direct access requires `share_token` on the URL. */
  unlisted: integer('unlisted').default(0).notNull(),
  /** Unguessable token required on the URL while the program is unlisted. */
  share_token: text('share_token'),
  feature_on_dashboard: integer('feature_on_dashboard').default(1).notNull(),
  public_signups: integer('public_signups').default(0).notNull(),
  /** volunteering = club volunteer work; general = other sign-ups that reuse this system. */
  signup_kind: text('signup_kind').default('volunteering').notNull(),
  priority: integer('priority'),
  archived_at: text('archived_at'),
  /** Free-form (`direct`) calendar event this sign-up is linked from. */
  calendar_event_id: integer('calendar_event_id').references(() => calendarEventsSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  createdByIdx: index('idx_volunteer_programs_created_by').on(table.created_by_member_id),
  slugUnique: uniqueIndex('volunteer_programs_slug_unique').on(table.slug),
  publishedIdx: index('idx_volunteer_programs_published').on(table.published),
  shareTokenUnique: uniqueIndex('volunteer_programs_share_token_unique').on(table.share_token),
  featureOnDashboardIdx: index('idx_volunteer_programs_feature_on_dashboard').on(table.feature_on_dashboard),
  publicSignupsIdx: index('idx_volunteer_programs_public_signups').on(table.public_signups),
  signupKindIdx: index('idx_volunteer_programs_signup_kind').on(table.signup_kind),
  archivedAtIdx: index('idx_volunteer_programs_archived_at').on(table.archived_at),
  calendarEventUnique: uniqueIndex('volunteer_programs_calendar_event_id_unique').on(table.calendar_event_id),
}));

export const volunteerProgramManagersSqlite = sqliteTable('volunteer_program_managers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  program_id: integer('program_id').notNull().references(() => volunteerProgramsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  programIdx: index('idx_volunteer_program_managers_program_id').on(table.program_id),
  memberIdx: index('idx_volunteer_program_managers_member_id').on(table.member_id),
  uniqueManager: uniqueIndex('volunteer_program_managers_program_member_unique').on(table.program_id, table.member_id),
}));

export const donationCollectionsSqlite = sqliteTable('donation_collections', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  cause_name: text('cause_name').notNull(),
  description: text('description'),
  start_date: text('start_date').notNull(),
  end_date: text('end_date').notNull(),
  minimum_amount_minor: integer('minimum_amount_minor').default(100).notNull(),
  /** JSON array of clickable donation amounts, in minor units. */
  suggested_amounts_minor: text('suggested_amounts_minor').default('[2500,5000,10000,25000,50000]').notNull(),
  /** Square/QuickBooks line item name; falls back to a generated label when unset. */
  payment_item_name: text('payment_item_name'),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  slugUnique: uniqueIndex('donation_collections_slug_unique').on(table.slug),
  endDateIdx: index('idx_donation_collections_end_date').on(table.end_date),
  createdByIdx: index('idx_donation_collections_created_by').on(table.created_by_member_id),
}));

export const donationCollectionManagersSqlite = sqliteTable('donation_collection_managers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  collection_id: integer('collection_id').notNull().references(() => donationCollectionsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  collectionIdx: index('idx_donation_collection_managers_collection_id').on(table.collection_id),
  memberIdx: index('idx_donation_collection_managers_member_id').on(table.member_id),
  uniqueManager: uniqueIndex('donation_collection_managers_collection_member_unique').on(
    table.collection_id,
    table.member_id
  ),
}));

export const volunteerCredentialsSqlite = sqliteTable('volunteer_credentials', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  description: text('description'),
  point_of_contact_email: text('point_of_contact_email').notNull(),
  /** Built-in key for automatically granted credentials; null for manually managed ones. */
  system_key: text('system_key'),
  /** When set, the credential is archived and hidden from normal listings. */
  archived_at: text('archived_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  systemKeyUnique: uniqueIndex('volunteer_credentials_system_key_unique').on(table.system_key),
  archivedAtIdx: index('idx_volunteer_credentials_archived_at').on(table.archived_at),
}));

export const volunteerCredentialManagersSqlite = sqliteTable('volunteer_credential_managers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  credential_id: integer('credential_id').notNull().references(() => volunteerCredentialsSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  credentialIdx: index('idx_volunteer_credential_managers_credential_id').on(table.credential_id),
  memberIdx: index('idx_volunteer_credential_managers_member_id').on(table.member_id),
  uniqueManager: uniqueIndex('volunteer_credential_managers_credential_member_unique').on(
    table.credential_id,
    table.member_id
  ),
}));

export const volunteerRolesSqlite = sqliteTable('volunteer_roles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  program_id: integer('program_id').notNull().references(() => volunteerProgramsSqlite.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  default_duration_minutes: integer('default_duration_minutes').default(180).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  programIdx: index('idx_volunteer_roles_program_id').on(table.program_id),
}));

export const volunteerRoleCredentialsSqlite = sqliteTable('volunteer_role_credentials', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  role_id: integer('role_id').notNull().references(() => volunteerRolesSqlite.id, { onDelete: 'cascade' }),
  credential_id: integer('credential_id').notNull().references(() => volunteerCredentialsSqlite.id, { onDelete: 'cascade' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  roleIdx: index('idx_volunteer_role_credentials_role_id').on(table.role_id),
  credentialIdx: index('idx_volunteer_role_credentials_credential_id').on(table.credential_id),
  uniqueRoleCredential: uniqueIndex('volunteer_role_credentials_role_credential_unique').on(
    table.role_id,
    table.credential_id
  ),
}));

export const memberVolunteerCredentialsSqlite = sqliteTable('member_volunteer_credentials', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  credential_id: integer('credential_id').notNull().references(() => volunteerCredentialsSqlite.id, { onDelete: 'cascade' }),
  granted_by_member_id: integer('granted_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  granted_at: text('granted_at').default(sql`datetime('now')`).notNull(),
  expires_at: text('expires_at'), // YYYY-MM-DD, optional — grant is valid through this date
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdx: index('idx_member_volunteer_credentials_member_id').on(table.member_id),
  credentialIdx: index('idx_member_volunteer_credentials_credential_id').on(table.credential_id),
  uniqueMemberCredential: uniqueIndex('member_volunteer_credentials_member_credential_unique').on(
    table.member_id,
    table.credential_id
  ),
}));

export const volunteerShiftsSqlite = sqliteTable('volunteer_shifts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  program_id: integer('program_id').notNull().references(() => volunteerProgramsSqlite.id, { onDelete: 'cascade' }),
  start_dt: text('start_dt').notNull(),
  end_dt: text('end_dt').notNull(),
  /** Hours of volunteer credit granted for completing this shift. */
  credit_hours: real('credit_hours').default(0).notNull(),
  recurrence_series_id: integer('recurrence_series_id'),
  recurrence_rule: text('recurrence_rule'),
  recurrence_date: text('recurrence_date'),
  /** When set, this shift is kept in sync with the attached free-form calendar event. */
  source_calendar_event_id: integer('source_calendar_event_id').references(() => calendarEventsSqlite.id, {
    onDelete: 'set null',
  }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  programIdx: index('idx_volunteer_shifts_program_id').on(table.program_id),
  startDtIdx: index('idx_volunteer_shifts_start_dt').on(table.start_dt),
  recurrenceSeriesIdx: index('idx_volunteer_shifts_recurrence_series_id').on(table.recurrence_series_id),
  sourceCalendarEventIdx: index('idx_volunteer_shifts_source_calendar_event_id').on(table.source_calendar_event_id),
}));

export const volunteerShiftExceptionsSqlite = sqliteTable('volunteer_shift_exceptions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  recurrence_series_id: integer('recurrence_series_id').notNull(),
  exception_date: text('exception_date').notNull(),
}, (table) => ({
  seriesIdx: index('idx_volunteer_shift_exceptions_series_id').on(table.recurrence_series_id),
  uniqueSeriesDate: uniqueIndex('volunteer_shift_exceptions_series_date_unique').on(
    table.recurrence_series_id,
    table.exception_date
  ),
}));

export const volunteerShiftRolesSqlite = sqliteTable('volunteer_shift_roles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  shift_id: integer('shift_id').notNull().references(() => volunteerShiftsSqlite.id, { onDelete: 'cascade' }),
  role_id: integer('role_id').notNull().references(() => volunteerRolesSqlite.id, { onDelete: 'cascade' }),
  volunteers_needed: integer('volunteers_needed').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  shiftIdx: index('idx_volunteer_shift_roles_shift_id').on(table.shift_id),
  roleIdx: index('idx_volunteer_shift_roles_role_id').on(table.role_id),
  uniqueShiftRole: uniqueIndex('volunteer_shift_roles_shift_role_unique').on(table.shift_id, table.role_id),
}));

export const volunteerSignupsSqlite = sqliteTable('volunteer_signups', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  shift_role_id: integer('shift_role_id').notNull().references(() => volunteerShiftRolesSqlite.id, { onDelete: 'cascade' }),
  member_id: integer('member_id').references(() => membersSqlite.id, { onDelete: 'cascade' }),
  guest_name: text('guest_name'),
  guest_email: text('guest_email'),
  access_token: text('access_token'),
  comments: text('comments'),
  signed_up_by_member_id: integer('signed_up_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  status: text('status').default('confirmed').notNull().$type<VolunteerSignupStatus>(),
  cancelled_at: text('cancelled_at'),
  reminder_sent_at: text('reminder_sent_at'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  shiftRoleIdx: index('idx_volunteer_signups_shift_role_id').on(table.shift_role_id),
  memberIdx: index('idx_volunteer_signups_member_id').on(table.member_id),
  statusIdx: index('idx_volunteer_signups_status').on(table.status),
  accessTokenUnique: uniqueIndex('volunteer_signups_access_token_unique').on(table.access_token),
  uniqueShiftRoleMember: uniqueIndex('volunteer_signups_shift_role_member_unique').on(
    table.shift_role_id,
    table.member_id
  ),
}));

export const volunteerHourLogsSqlite = sqliteTable('volunteer_hour_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  member_id: integer('member_id').notNull().references(() => membersSqlite.id, { onDelete: 'cascade' }),
  volunteer_date: text('volunteer_date').notNull(), // YYYY-MM-DD
  hours: real('hours').notNull(),
  description: text('description').notNull(),
  created_by_member_id: integer('created_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  updated_by_member_id: integer('updated_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdx: index('idx_volunteer_hour_logs_member_id').on(table.member_id),
  dateIdx: index('idx_volunteer_hour_logs_volunteer_date').on(table.volunteer_date),
  createdAtIdx: index('idx_volunteer_hour_logs_created_at').on(table.created_at),
}));

export const expenseReportsSqlite = sqliteTable('expense_reports', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind').notNull().$type<ExpenseReportKind>(),
  status: text('status').default('pending_review').notNull().$type<ExpenseReportStatus>(),
  member_id: integer('member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  submitter_name: text('submitter_name').notNull(),
  submitter_email: text('submitter_email').notNull(),
  submitter_phone: text('submitter_phone'),
  mailing_address: text('mailing_address'),
  access_token: text('access_token'),
  committee_id: integer('committee_id').references(() => governanceCommitteesSqlite.id, { onDelete: 'set null' }),
  committee_name: text('committee_name'),
  committee_custom: text('committee_custom'),
  purpose: text('purpose'),
  requested_amount_minor: integer('requested_amount_minor').notNull(),
  requested_currency: text('requested_currency').default('usd').notNull(),
  amount_justification: text('amount_justification'),
  used_club_credit_card: integer('used_club_credit_card'),
  club_credit_card_owner_member_id: integer('club_credit_card_owner_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  club_credit_card_owner_name: text('club_credit_card_owner_name'),
  comments: text('comments'),
  activity_date: text('activity_date'),
  from_kind: text('from_kind').$type<ExpenseFromKind>(),
  from_other: text('from_other'),
  to_kind: text('to_kind').$type<ExpenseToKind>(),
  to_other: text('to_other'),
  round_trip_miles: real('round_trip_miles'),
  trip_purpose: text('trip_purpose').$type<ExpenseTripPurpose>(),
  trip_purpose_other: text('trip_purpose_other'),
  status_changed_by_member_id: integer('status_changed_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  status_changed_by_name: text('status_changed_by_name'),
  status_changed_at: text('status_changed_at'),
  last_updated_by_member_id: integer('last_updated_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  last_updated_by_name: text('last_updated_by_name'),
  submitted_at: text('submitted_at').default(sql`datetime('now')`).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  memberIdx: index('idx_expense_reports_member_id').on(table.member_id),
  emailIdx: index('idx_expense_reports_submitter_email').on(table.submitter_email),
  statusIdx: index('idx_expense_reports_status').on(table.status),
  submittedIdx: index('idx_expense_reports_submitted_at').on(table.submitted_at),
  accessTokenUnique: uniqueIndex('expense_reports_access_token_unique').on(table.access_token),
}));

export const expenseReportItemsSqlite = sqliteTable('expense_report_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  report_id: integer('report_id').notNull().references(() => expenseReportsSqlite.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  expense_date: text('expense_date').notNull(),
  amount_minor: integer('amount_minor').notNull(),
  currency: text('currency').default('usd').notNull().$type<ExpenseReceiptCurrency>(),
  currency_other: text('currency_other'),
  includes_durable_good: integer('includes_durable_good').default(0).notNull(),
  no_receipt_explanation: text('no_receipt_explanation'),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  reportIdx: index('idx_expense_report_items_report_id').on(table.report_id),
}));

export const expenseDocumentsSqlite = sqliteTable('expense_documents', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  expense_item_id: integer('expense_item_id').notNull().references(() => expenseReportItemsSqlite.id, { onDelete: 'cascade' }),
  document_type: text('document_type').default('receipt').notNull().$type<ExpenseDocumentType>(),
  storage_key: text('storage_key').notNull(),
  original_filename: text('original_filename').notNull(),
  mime_type: text('mime_type').notNull(),
  byte_size: integer('byte_size').notNull(),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
  updated_at: text('updated_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  expenseItemIdx: index('idx_expense_documents_expense_item_id').on(table.expense_item_id),
  oneReceiptPerExpense: uniqueIndex('expense_documents_one_receipt_per_expense')
    .on(table.expense_item_id)
    .where(sql`${table.document_type} = 'receipt'`),
}));

export const expenseReportNotesSqlite = sqliteTable('expense_report_notes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  report_id: integer('report_id').notNull().references(() => expenseReportsSqlite.id, { onDelete: 'cascade' }),
  author_member_id: integer('author_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  author_name: text('author_name').notNull(),
  body: text('body').notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  reportIdx: index('idx_expense_report_notes_report_id').on(table.report_id),
}));

export type ExpenseReportChangeKind = 'fields' | 'status';

export const expenseReportChangesSqlite = sqliteTable('expense_report_changes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  report_id: integer('report_id').notNull().references(() => expenseReportsSqlite.id, { onDelete: 'cascade' }),
  actor_member_id: integer('actor_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  actor_name: text('actor_name').notNull(),
  kind: text('kind').notNull().$type<ExpenseReportChangeKind>(),
  summary: text('summary').notNull(),
  details: text('details'),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  reportIdx: index('idx_expense_report_changes_report_id').on(table.report_id),
}));

export const expenseReimbursementChecksSqlite = sqliteTable('expense_reimbursement_checks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  payee_member_id: integer('payee_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  payee_name: text('payee_name').notNull(),
  payee_email: text('payee_email').notNull(),
  check_number: text('check_number').notNull(),
  amount_minor: integer('amount_minor').notNull(),
  currency: text('currency').default('usd').notNull(),
  issued_by_member_id: integer('issued_by_member_id').references(() => membersSqlite.id, { onDelete: 'set null' }),
  issued_by_name: text('issued_by_name').notNull(),
  issued_at: text('issued_at').default(sql`datetime('now')`).notNull(),
  created_at: text('created_at').default(sql`datetime('now')`).notNull(),
}, (table) => ({
  payeeMemberIdx: index('idx_expense_reimbursement_checks_payee_member_id').on(table.payee_member_id),
  issuedAtIdx: index('idx_expense_reimbursement_checks_issued_at').on(table.issued_at),
}));

export const expenseReimbursementCheckReportsSqlite = sqliteTable('expense_reimbursement_check_reports', {
  check_id: integer('check_id').notNull().references(() => expenseReimbursementChecksSqlite.id, { onDelete: 'cascade' }),
  report_id: integer('report_id').notNull().references(() => expenseReportsSqlite.id, { onDelete: 'cascade' }),
}, (table) => ({
  pk: primaryKey({ columns: [table.check_id, table.report_id] }),
  reportUnique: uniqueIndex('expense_reimbursement_check_reports_report_unique').on(table.report_id),
  checkIdx: index('idx_expense_reimbursement_check_reports_check_id').on(table.check_id),
}));

// ========== PostgreSQL Schema ==========
export const membersPg = pgTable('members', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  email: textPg('email').notNull(),
  phone: textPg('phone'),
  first_name: textPg('first_name'),
  last_name: textPg('last_name'),
  date_of_birth: date('date_of_birth'),
  mailing_address: textPg('mailing_address'),
  emergency_contact_name: textPg('emergency_contact_name'),
  emergency_contact_phone: textPg('emergency_contact_phone'),
  preferred_pronouns: textPg('preferred_pronouns'),
  usa_curling_competition_gender: textPg('usa_curling_competition_gender').default('Unspecified'),
  usa_curling_membership_opt_in: integerPg('usa_curling_membership_opt_in'),
  uswca_membership_opt_in: integerPg('uswca_membership_opt_in'),
  usa_curling_membership_number: textPg('usa_curling_membership_number'),
  name_tag_name: textPg('name_tag_name'),
  name_tag_include_pronouns: integerPg('name_tag_include_pronouns'),
  guardian_first_name: textPg('guardian_first_name'),
  guardian_last_name: textPg('guardian_last_name'),
  guardian_email: textPg('guardian_email'),
  guardian_phone: textPg('guardian_phone'),
  lifetime_member: integerPg('lifetime_member').default(0).notNull(),
  is_server_admin: integerPg('is_server_admin').default(0).notNull(),
  is_calendar_admin: integerPg('is_calendar_admin').default(0).notNull(),
  is_content_admin: integerPg('is_content_admin').default(0).notNull(),
  is_sponsor_admin: integerPg('is_sponsor_admin').default(0).notNull(),
  opted_in_sms: integerPg('opted_in_sms').default(0).notNull(),
  email_subscribed: integerPg('email_subscribed').default(1).notNull(),
  email_visible: integerPg('email_visible').default(0).notNull(),
  phone_visible: integerPg('phone_visible').default(0).notNull(),
  // Set when the member dismisses or confirms the dashboard contact-settings nudge.
  contact_settings_nudge_dismissed: integerPg('contact_settings_nudge_dismissed').default(0).notNull(),
  theme_preference: textPg('theme_preference').default('system'),
  // Session for which the member last dismissed or visited the availability reminder.
  availability_reminder_acked_session_id: integerPg('availability_reminder_acked_session_id').references(
    () => curlingSessionsPg.id,
    { onDelete: 'set null' },
  ),
  baseline_other_club_experience_years: doublePrecision('baseline_other_club_experience_years').default(0).notNull(),
  baseline_club_experience_years: doublePrecision('baseline_club_experience_years').default(0).notNull(),
  account_kind: textPg('account_kind').default('person').notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  emailIdx: indexPg('idx_members_email').on(table.email),
  phoneIdx: indexPg('idx_members_phone').on(table.phone),
  accountKindIdx: indexPg('idx_members_account_kind').on(table.account_kind),
}));

export const authCodesPg = pgTable('auth_codes', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  contact: textPg('contact').notNull(),
  code: textPg('code').notNull(),
  expires_at: timestamp('expires_at', { withTimezone: false }).notNull(),
  used: integerPg('used').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  contactIdx: indexPg('idx_auth_codes_contact').on(table.contact),
  codeIdx: indexPg('idx_auth_codes_code').on(table.code),
}));

export const authTokensPg = pgTable('auth_tokens', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  actor_member_id: integerPg('actor_member_id').references(() => membersPg.id, { onDelete: 'cascade' }),
  token: textPg('token').notNull().unique(),
  expires_at: timestamp('expires_at', { withTimezone: false }).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  tokenIdx: indexPg('idx_auth_tokens_token').on(table.token),
  memberIdIdx: indexPg('idx_auth_tokens_member_id').on(table.member_id),
  actorMemberIdIdx: indexPg('idx_auth_tokens_actor_member_id').on(table.actor_member_id),
}));

export const personalAccessTokensPg = pgTable('personal_access_tokens', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  name: textPg('name').notNull(),
  token_hash: textPg('token_hash').notNull().unique(),
  token_prefix: textPg('token_prefix').notNull(),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  last_used_at: timestamp('last_used_at', { withTimezone: false }),
  expires_at: timestamp('expires_at', { withTimezone: false }),
  revoked_at: timestamp('revoked_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  tokenHashIdx: indexPg('idx_personal_access_tokens_token_hash').on(table.token_hash),
  memberIdIdx: indexPg('idx_personal_access_tokens_member_id').on(table.member_id),
}));

export const webauthnCredentialsPg = pgTable('webauthn_credentials', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  credential_id: textPg('credential_id').notNull().unique(),
  public_key: textPg('public_key').notNull(),
  counter: integerPg('counter').notNull().default(0),
  device_type: textPg('device_type'),
  backed_up: integerPg('backed_up').default(0).notNull(),
  transports: textPg('transports'),
  aaguid: textPg('aaguid'),
  name: textPg('name').notNull(),
  last_used_at: timestamp('last_used_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  credentialIdIdx: indexPg('idx_webauthn_credentials_credential_id').on(table.credential_id),
  memberIdIdx: indexPg('idx_webauthn_credentials_member_id').on(table.member_id),
}));

export const webauthnChallengesPg = pgTable('webauthn_challenges', {
  id: textPg('id').primaryKey(),
  challenge: textPg('challenge').notNull(),
  purpose: textPg('purpose').notNull(),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'cascade' }),
  expires_at: timestamp('expires_at', { withTimezone: false }).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  expiresAtIdx: indexPg('idx_webauthn_challenges_expires_at').on(table.expires_at),
  memberIdIdx: indexPg('idx_webauthn_challenges_member_id').on(table.member_id),
}));

export const rolesPg = pgTable('roles', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  code: textPg('code').notNull().unique(),
  name: textPg('name').notNull(),
  description: textPg('description'),
  is_system: integerPg('is_system').default(0).notNull(),
  is_computed: integerPg('is_computed').default(0).notNull(),
  is_assignable: integerPg('is_assignable').default(1).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  codeIdx: indexPg('idx_roles_code').on(table.code),
  systemIdx: indexPg('idx_roles_is_system').on(table.is_system),
}));

export const roleScopeRulesPg = pgTable('role_scope_rules', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  role_id: integerPg('role_id').notNull().references(() => rolesPg.id, { onDelete: 'cascade' }),
  scope: textPg('scope').notNull(),
  effect: textPg('effect').notNull().$type<'allow' | 'deny'>(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  roleIdIdx: indexPg('idx_role_scope_rules_role_id').on(table.role_id),
  scopeIdx: indexPg('idx_role_scope_rules_scope').on(table.scope),
  uniqueRoleScope: uniqueIndexPg('role_scope_rules_role_id_scope_unique').on(table.role_id, table.scope),
}));

export const memberRoleAssignmentsPg = pgTable('member_role_assignments', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  role_id: integerPg('role_id').notNull().references(() => rolesPg.id, { onDelete: 'cascade' }),
  resource_type: textPg('resource_type'),
  resource_id: integerPg('resource_id'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdIdx: indexPg('idx_member_role_assignments_member_id').on(table.member_id),
  roleIdIdx: indexPg('idx_member_role_assignments_role_id').on(table.role_id),
  resourceIdx: indexPg('idx_member_role_assignments_resource').on(table.resource_type, table.resource_id),
  uniqueMemberRoleContext: uniqueIndexPg('member_role_assignments_member_role_resource_unique').on(
    table.member_id,
    table.role_id,
    table.resource_type,
    table.resource_id
  ),
}));

export const memberAccountAccessDelegationsPg = pgTable('member_account_access_delegations', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  grantor_member_id: integerPg('grantor_member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'cascade' }),
  grantee_member_id: integerPg('grantee_member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  grantorGranteeUnique: uniqueIndexPg('member_account_access_grantor_grantee_unique').on(
    table.grantor_member_id,
    table.grantee_member_id
  ),
  granteeIdx: indexPg('idx_member_account_access_delegations_grantee').on(table.grantee_member_id),
}));

export const curlingSeasonsPg = pgTable('curling_seasons', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  start_date: date('start_date').notNull(),
  end_date: date('end_date').notNull(),
  /** Mautic segment (static list) id for this season's active members. */
  mautic_segment_id: integerPg('mautic_segment_id'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

export const curlingSessionsPg = pgTable('curling_sessions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  season_id: integerPg('season_id')
    .notNull()
    .references(() => curlingSeasonsPg.id, { onDelete: 'restrict' }),
  name: textPg('name').notNull(),
  start_date: date('start_date').notNull(),
  end_date: date('end_date').notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  seasonIdx: indexPg('idx_curling_sessions_season_id').on(table.season_id),
  seasonStartIdx: indexPg('idx_curling_sessions_season_start').on(table.season_id, table.start_date),
}));

export const leaguesPg = pgTable('leagues', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  session_id: integerPg('session_id').references(() => curlingSessionsPg.id, { onDelete: 'set null' }),
  name: textPg('name').notNull(),
  day_of_week: integerPg('day_of_week').notNull(),
  format: textPg('format').notNull().$type<'teams' | 'doubles' | 'instructional'>(),
  start_date: date('start_date').notNull(),
  end_date: date('end_date').notNull(),
  /** Length of each draw slot in minutes (calendar + ice conflict windows). */
  draw_duration_minutes: integerPg('draw_duration_minutes').notNull().default(120),
  league_type: textPg('league_type').notNull().default('standard').$type<'standard' | 'bring_your_own_team'>(),
  capacity_type: textPg('capacity_type').notNull().default('individual').$type<'individual' | 'team'>(),
  capacity_value: integerPg('capacity_value').default(0).notNull(),
  registration_fee_minor: integerPg('registration_fee_minor').default(0).notNull(),
  registration_fee_override_minor: integerPg('registration_fee_override_minor'),
  requires_club_membership: integerPg('requires_club_membership').default(1).notNull(),
  min_experience_years: doublePrecision('min_experience_years'),
  max_experience_years: doublePrecision('max_experience_years'),
  min_age: integerPg('min_age'),
  max_age: integerPg('max_age'),
  first_day_of_play: date('first_day_of_play'),
  last_day_of_play: date('last_day_of_play'),
  allows_waitlist: integerPg('allows_waitlist').default(1).notNull(),
  waitlist_id: integerPg('waitlist_id'),
  is_play_in_based: integerPg('is_play_in_based').default(0).notNull(),
  /** When set, Junior Recreational membership places registrants on this league's roster. */
  is_junior_recreational: integerPg('is_junior_recreational').default(0).notNull(),
  /** When set, returning members can receive a guaranteed return without counting toward the 2-league return quota. */
  exempt_from_return_quota: integerPg('exempt_from_return_quota').default(0).notNull(),
  /** Number of roster spots decided by playdowns for play-in based leagues (auto-entry spots = capacity_value - play_in_spot_count). */
  play_in_spot_count: integerPg('play_in_spot_count').default(2).notNull(),
  allows_sabbatical: integerPg('allows_sabbatical').default(1).notNull(),
  allows_drop_ins: integerPg('allows_drop_ins').default(0).notNull(),
  drop_in_fee_minor: integerPg('drop_in_fee_minor'),
  /** When 0, members cannot see the league teams list. Managers can still manage teams. */
  teams_published: integerPg('teams_published').default(1).notNull(),
  predecessor_league_id: integerPg('predecessor_league_id'),
  successor_league_id: integerPg('successor_league_id'),
  public_notes: textPg('public_notes'),
  /** Optional URL shown as an Additional rules link on the public leagues page. */
  additional_rules_url: textPg('additional_rules_url'),
  team_formation: textPg('team_formation').notNull().default('coordinator').$type<'coordinator' | 'skips_draft'>(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  sessionIdx: indexPg('idx_leagues_session_id').on(table.session_id),
  predIdx: indexPg('idx_leagues_predecessor_league_id').on(table.predecessor_league_id),
  succIdx: indexPg('idx_leagues_successor_league_id').on(table.successor_league_id),
  waitlistIdx: indexPg('idx_leagues_waitlist_id').on(table.waitlist_id),
  leagueTypeIdx: indexPg('idx_leagues_league_type').on(table.league_type),
}));

export const leagueWaitlistsPg = pgTable('league_waitlists', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  status: textPg('status').notNull().default('active').$type<LeagueWaitlistStatusSqlite>(),
  /** First N stored-order entries are frozen; additional joiners cannot pass them. */
  frozen_entry_count: integerPg('frozen_entry_count').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  statusIdx: indexPg('idx_league_waitlists_status').on(table.status),
}));

export const registrationStateTransitionsPg = pgTable('registration_state_transitions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  season_id: integerPg('season_id')
    .notNull()
    .references(() => curlingSeasonsPg.id, { onDelete: 'cascade' }),
  session_id: integerPg('session_id')
    .notNull()
    .references(() => curlingSessionsPg.id, { onDelete: 'cascade' }),
  effective_at: timestamp('effective_at', { withTimezone: false }).notNull(),
  state: textPg('state').notNull().$type<RegistrationPeriodStateSqlite>(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  seasonIdx: indexPg('idx_registration_state_transitions_season_id').on(table.season_id),
  sessionIdx: indexPg('idx_registration_state_transitions_session_id').on(table.session_id),
  lookupIdx: indexPg('idx_registration_state_transitions_lookup').on(table.season_id, table.session_id, table.effective_at),
}));

export const curlingRegistrationsPg = pgTable('curling_registrations', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  season_id: integerPg('season_id')
    .notNull()
    .references(() => curlingSeasonsPg.id, { onDelete: 'restrict' }),
  session_id: integerPg('session_id')
    .notNull()
    .references(() => curlingSessionsPg.id, { onDelete: 'restrict' }),
  submitted_by_member_id: integerPg('submitted_by_member_id').references(() => membersPg.id, { onDelete: 'restrict' }),
  curler_member_id: integerPg('curler_member_id').references(() => membersPg.id, { onDelete: 'restrict' }),
  returning_member_answer: integerPg('returning_member_answer'),
  registering_for_self: integerPg('registering_for_self'),
  demographics_current_confirmed: integerPg('demographics_current_confirmed').default(0).notNull(),
  guardian_first_name: textPg('guardian_first_name'),
  guardian_last_name: textPg('guardian_last_name'),
  guardian_email: textPg('guardian_email'),
  guardian_phone: textPg('guardian_phone'),
  membership_option: textPg('membership_option').notNull().default('none').$type<CurlingMembershipOptionSqlite>(),
  ice_privileges_choice: textPg('ice_privileges_choice').notNull().default('none').$type<CurlingIcePrivilegesChoiceSqlite>(),
  experience_type: textPg('experience_type').$type<CurlingExperienceTypeSqlite>(),
  experience_self_reported_years: doublePrecision('experience_self_reported_years'),
  student_discount_claimed: integerPg('student_discount_claimed').default(0).notNull(),
  student_institution: textPg('student_institution'),
  reciprocal_discount_claimed: integerPg('reciprocal_discount_claimed').default(0).notNull(),
  reciprocal_club_name: textPg('reciprocal_club_name'),
  last_fee_preview_json: jsonb('last_fee_preview_json'),
  payment_decision_json: jsonb('payment_decision_json'),
  desired_league_count: integerPg('desired_league_count'),
  basic_ice_fallback_interest: integerPg('basic_ice_fallback_interest'),
  tuesday_backup_waitlist_id: integerPg('tuesday_backup_waitlist_id'),
  membership_committee_comments: textPg('membership_committee_comments'),
  name_tag_replacement_quantity: integerPg('name_tag_replacement_quantity'),
  usa_curling_membership_opt_in: integerPg('usa_curling_membership_opt_in'),
  uswca_membership_opt_in: integerPg('uswca_membership_opt_in'),
  special_link_id: integerPg('special_link_id'),
  status: textPg('status').notNull().default('identity_incomplete').$type<CurlingRegistrationStatusSqlite>(),
  shell_completed_at: timestamp('shell_completed_at', { withTimezone: false }),
  submitted_at: timestamp('submitted_at', { withTimezone: false }),
  cancelled_at: timestamp('cancelled_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  seasonIdx: indexPg('idx_curling_registrations_season_id').on(table.season_id),
  sessionIdx: indexPg('idx_curling_registrations_session_id').on(table.session_id),
  curlerIdx: indexPg('idx_curling_registrations_curler_member_id').on(table.curler_member_id),
  submitterIdx: indexPg('idx_curling_registrations_submitted_by_member_id').on(table.submitted_by_member_id),
  statusIdx: indexPg('idx_curling_registrations_status').on(table.status),
  resumeIdx: indexPg('idx_curling_registrations_resume').on(table.season_id, table.session_id, table.curler_member_id, table.status),
  specialLinkIdx: indexPg('idx_curling_registrations_special_link_id').on(table.special_link_id),
}));

/** Staff-issued membership registration invites that work when registration is closed. */
export const registrationSpecialLinksPg = pgTable('registration_special_links', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  season_id: integerPg('season_id')
    .notNull()
    .references(() => curlingSeasonsPg.id, { onDelete: 'restrict' }),
  session_id: integerPg('session_id')
    .notNull()
    .references(() => curlingSessionsPg.id, { onDelete: 'restrict' }),
  token: textPg('token').notNull(),
  label: textPg('label'),
  registrant_email: textPg('registrant_email').notNull(),
  allow_league_registration: integerPg('allow_league_registration').default(0).notNull(),
  allowed_league_ids: jsonb('allowed_league_ids'),
  used: integerPg('used').default(0).notNull(),
  invalidated: integerPg('invalidated').default(0).notNull(),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  used_at: timestamp('used_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  sessionIdx: indexPg('idx_registration_special_links_session_id').on(table.session_id),
  tokenIdx: uniqueIndexPg('registration_special_links_token_unique_pg').on(table.token),
}));

export const curlingLeagueSabbaticalsPg = pgTable('curling_league_sabbaticals', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  partner_member_id: integerPg('partner_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  lineage_key: textPg('lineage_key'),
  original_league_id: integerPg('original_league_id')
    .notNull()
    .references(() => leaguesPg.id, { onDelete: 'restrict' }),
  current_league_id: integerPg('current_league_id')
    .notNull()
    .references(() => leaguesPg.id, { onDelete: 'restrict' }),
  source_registration_id: integerPg('source_registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  first_sabbatical_league_id: integerPg('first_sabbatical_league_id')
    .notNull()
    .references(() => leaguesPg.id, { onDelete: 'restrict' }),
  first_sabbatical_start_date: date('first_sabbatical_start_date').notNull(),
  status: textPg('status').notNull().default('active').$type<CurlingLeagueSabbaticalStatusSqlite>(),
  staff_override: integerPg('staff_override').default(0).notNull(),
  staff_override_reason: textPg('staff_override_reason'),
  released_at: timestamp('released_at', { withTimezone: false }),
  released_reason: textPg('released_reason'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdx: indexPg('idx_curling_league_sabbaticals_member_id').on(table.member_id),
  partnerMemberIdx: indexPg('idx_curling_league_sabbaticals_partner_member_id').on(table.partner_member_id),
  leagueIdx: indexPg('idx_curling_league_sabbaticals_current_league_id').on(table.current_league_id),
  statusIdx: indexPg('idx_curling_league_sabbaticals_status').on(table.status),
  firstStartIdx: indexPg('idx_curling_league_sabbaticals_first_start').on(table.first_sabbatical_start_date),
}));

export const registrationPolicyAcceptancesPg = pgTable('registration_policy_acceptances', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  registration_id: integerPg('registration_id')
    .notNull()
    .references(() => curlingRegistrationsPg.id, { onDelete: 'cascade' }),
  policy_type: textPg('policy_type').notNull().$type<PolicyAcceptanceKindSqlite>(),
  policy_url: textPg('policy_url').notNull(),
  accepted_by_member_id: integerPg('accepted_by_member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  accepted_for_member_id: integerPg('accepted_for_member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  accepted_at: timestamp('accepted_at', { withTimezone: false }).notNull(),
  policy_version: textPg('policy_version'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  regIdx: indexPg('idx_registration_policy_acceptances_registration_id').on(table.registration_id),
  regPolicyUnique: uniqueIndexPg('registration_policy_acceptances_registration_policy_unique').on(
    table.registration_id,
    table.policy_type
  ),
}));

export const registrationSelectionsPg = pgTable('registration_selections', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  registration_id: integerPg('registration_id')
    .notNull()
    .references(() => curlingRegistrationsPg.id, { onDelete: 'cascade' }),
  league_id: integerPg('league_id').references(() => leaguesPg.id, { onDelete: 'set null' }),
  selection_type: textPg('selection_type').notNull().$type<CurlingRegistrationSelectionKindSqlite>(),
  rank: integerPg('rank'),
  replaces_league_id: integerPg('replaces_league_id').references(() => leaguesPg.id, { onDelete: 'set null' }),
  related_sabbatical_id: integerPg('related_sabbatical_id').references(() => curlingLeagueSabbaticalsPg.id, {
    onDelete: 'set null',
  }),
  is_temporary_sabbatical_fill: integerPg('is_temporary_sabbatical_fill').default(0).notNull(),
  byot_teammate_text: textPg('byot_teammate_text'),
  team_roster_placements: textPg('team_roster_placements'),
  status: textPg('status').notNull().default('draft').$type<CurlingRegistrationSelectionStatusSqlite>(),
  fee_amount_minor_snapshot: integerPg('fee_amount_minor_snapshot').default(0).notNull(),
  discount_amount_minor_snapshot: integerPg('discount_amount_minor_snapshot').default(0).notNull(),
  notes: textPg('notes'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  regIdx: indexPg('idx_registration_selections_registration_id').on(table.registration_id),
  leagueIdx: indexPg('idx_registration_selections_league_id').on(table.league_id),
  typeIdx: indexPg('idx_registration_selections_selection_type').on(table.selection_type),
  statusIdx: indexPg('idx_registration_selections_status').on(table.status),
}));

export const registrationLeaguePrioritiesPg = pgTable('registration_league_priorities', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  registration_id: integerPg('registration_id')
    .notNull()
    .references(() => curlingRegistrationsPg.id, { onDelete: 'cascade' }),
  league_id: integerPg('league_id')
    .notNull()
    .references(() => leaguesPg.id, { onDelete: 'cascade' }),
  priority_rank: integerPg('priority_rank').notNull(),
  byot_teammate_text: textPg('byot_teammate_text'),
  team_roster_placements: textPg('team_roster_placements'),
  fee_amount_minor_snapshot: integerPg('fee_amount_minor_snapshot').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  regIdx: indexPg('idx_registration_league_priorities_registration_id').on(table.registration_id),
  leagueIdx: indexPg('idx_registration_league_priorities_league_id').on(table.league_id),
  regLeagueUnique: uniqueIndexPg('registration_league_priorities_registration_league_unique').on(
    table.registration_id,
    table.league_id,
  ),
  regRankUnique: uniqueIndexPg('registration_league_priorities_registration_rank_unique').on(
    table.registration_id,
    table.priority_rank,
  ),
}));

export const financialAssistanceRequestsPg = pgTable('financial_assistance_requests', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  registration_id: integerPg('registration_id')
    .notNull()
    .references(() => curlingRegistrationsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  requested_percentage: doublePrecision('requested_percentage').notNull(),
  approved_percentage: doublePrecision('approved_percentage'),
  status: textPg('status').notNull().default('pending').$type<FinancialAssistanceStatusSqlite>(),
  reviewed_by_member_id: integerPg('reviewed_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  reviewed_at: timestamp('reviewed_at', { withTimezone: false }),
  staff_notes: textPg('staff_notes'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  regIdx: indexPg('idx_financial_assistance_requests_registration_id').on(table.registration_id),
}));

export const registrationInvoicesPg = pgTable('registration_invoices', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  registration_id: integerPg('registration_id')
    .notNull()
    .references(() => curlingRegistrationsPg.id, { onDelete: 'cascade' }),
  payer_member_id: integerPg('payer_member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  status: textPg('status').notNull().default('draft').$type<RegistrationInvoiceStatusSqlite>(),
  subtotal_minor: integerPg('subtotal_minor').default(0).notNull(),
  discount_minor: integerPg('discount_minor').default(0).notNull(),
  total_minor: integerPg('total_minor').default(0).notNull(),
  currency: textPg('currency').notNull().default('usd'),
  deferred: integerPg('deferred').default(0).notNull(),
  deferred_reason: textPg('deferred_reason'),
  stripe_checkout_session_id: textPg('stripe_checkout_session_id'),
  stripe_payment_intent_id: textPg('stripe_payment_intent_id'),
  payment_order_id: integerPg('payment_order_id'),
  paid_at: timestamp('paid_at', { withTimezone: false }),
  offline_payment_note: textPg('offline_payment_note'),
  offline_recorded_by_member_id: integerPg('offline_recorded_by_member_id').references(() => membersPg.id, {
    onDelete: 'set null',
  }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  regIdx: indexPg('idx_registration_invoices_registration_id').on(table.registration_id),
  payerIdx: indexPg('idx_registration_invoices_payer_member_id').on(table.payer_member_id),
  statusIdx: indexPg('idx_registration_invoices_status').on(table.status),
  checkoutIdx: indexPg('idx_registration_invoices_stripe_checkout_session_id').on(table.stripe_checkout_session_id),
}));

export const registrationInvoiceLineItemsPg = pgTable('registration_invoice_line_items', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  invoice_id: integerPg('invoice_id')
    .notNull()
    .references(() => registrationInvoicesPg.id, { onDelete: 'cascade' }),
  line_type: textPg('line_type').notNull().$type<RegistrationInvoiceLineKindSqlite>(),
  description: textPg('description').notNull(),
  related_league_id: integerPg('related_league_id').references(() => leaguesPg.id, { onDelete: 'set null' }),
  related_selection_id: integerPg('related_selection_id').references(() => registrationSelectionsPg.id, {
    onDelete: 'set null',
  }),
  amount_minor: integerPg('amount_minor').notNull(),
  discount_eligible: integerPg('discount_eligible').default(1).notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  invoiceIdx: indexPg('idx_registration_invoice_line_items_invoice_id').on(table.invoice_id),
}));

export const registrationPaymentItemNamesPg = pgTable('registration_payment_item_names', {
  line_type: textPg('line_type').primaryKey().notNull().$type<RegistrationPaymentItemLineTypeSqlite>(),
  payment_item_name: textPg('payment_item_name'),
});

export const registrationPriceSettingsPg = pgTable('registration_price_settings', {
  scope: textPg('scope').primaryKey().notNull().default('singleton'),
  regular_membership_fee_minor: integerPg('regular_membership_fee_minor').default(0).notNull(),
  social_membership_fee_minor: integerPg('social_membership_fee_minor').default(0).notNull(),
  spare_only_ice_privilege_fee_minor: integerPg('spare_only_ice_privilege_fee_minor').default(0).notNull(),
  sabbatical_fee_minor: integerPg('sabbatical_fee_minor').default(0).notNull(),
  junior_recreational_fee_minor: integerPg('junior_recreational_fee_minor').default(0).notNull(),
  default_league_fee_minor: integerPg('default_league_fee_minor').default(0).notNull(),
  replacement_name_tag_fee_minor: integerPg('replacement_name_tag_fee_minor').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

export const registrationDiscountSettingsPg = pgTable('registration_discount_settings', {
  scope: textPg('scope').primaryKey().notNull().default('singleton'),
  student_discount_amount_type: textPg('student_discount_amount_type').notNull().default('dollar').$type<'dollar' | 'percent'>(),
  student_discount_amount_value: integerPg('student_discount_amount_value').default(0).notNull(),
  reciprocal_discount_amount_type: textPg('reciprocal_discount_amount_type').notNull().default('dollar').$type<'dollar' | 'percent'>(),
  reciprocal_discount_amount_value: integerPg('reciprocal_discount_amount_value').default(0).notNull(),
  winter_only_discount_amount_type: textPg('winter_only_discount_amount_type').notNull().default('dollar').$type<'dollar' | 'percent'>(),
  winter_only_discount_amount_value: integerPg('winter_only_discount_amount_value').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

/** Singleton: optional password gate for early (pre-priority) registration access. */
export const registrationEarlyAccessSettingsPg = pgTable('registration_early_access_settings', {
  scope: textPg('scope').primaryKey().notNull().default('singleton'),
  enabled: integerPg('enabled').default(0).notNull(),
  password_hash: textPg('password_hash'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

/** Singleton: hide league placement and hold related emails while staff assign leagues. */
export const registrationLeagueProcessingSettingsPg = pgTable('registration_league_processing_settings', {
  scope: textPg('scope').primaryKey().notNull().default('singleton'),
  enabled: integerPg('enabled').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

/** Singleton: last parent-org confirmation email blast started from Org rosters. */
export const parentOrgConfirmationEmailStatePg = pgTable('parent_org_confirmation_email_state', {
  scope: textPg('scope').primaryKey().notNull().default('singleton'),
  last_queued_at: timestamp('last_queued_at', { withTimezone: false }),
  last_queued_count: integerPg('last_queued_count').default(0).notNull(),
  last_skipped_no_email: integerPg('last_skipped_no_email').default(0).notNull(),
  last_confirm_by_date: textPg('last_confirm_by_date'),
  last_actor_member_id: integerPg('last_actor_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

export const rosterConfirmationEmailJobsPg = pgTable('roster_confirmation_email_jobs', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  session_id: integerPg('session_id')
    .notNull()
    .references(() => curlingSessionsPg.id, { onDelete: 'cascade' }),
  actor_member_id: integerPg('actor_member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  status: textPg('status').notNull().$type<RosterConfirmationEmailJobStatusSqlite>(),
  unsent_only: integerPg('unsent_only').notNull().default(0),
  frontend_base_url: textPg('frontend_base_url'),
  member_ids_json: jsonb('member_ids_json').notNull(),
  cursor: integerPg('cursor').notNull().default(0),
  total: integerPg('total').notNull().default(0),
  sent: integerPg('sent').notNull().default(0),
  skipped: integerPg('skipped').notNull().default(0),
  failed: integerPg('failed').notNull().default(0),
  errors_json: jsonb('errors_json').notNull().default(sql`'[]'::jsonb`),
  started_at: timestamp('started_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
  finished_at: timestamp('finished_at', { withTimezone: false }),
}, (table) => ({
  sessionIdx: indexPg('idx_roster_confirmation_email_jobs_session_id').on(table.session_id),
  statusIdx: indexPg('idx_roster_confirmation_email_jobs_status').on(table.status),
}));

/** Per season/session deadline for voluntary "pay later" registration payment. */
export const registrationPaymentDeadlinesPg = pgTable('registration_payment_deadlines', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  season_id: integerPg('season_id')
    .notNull()
    .references(() => curlingSeasonsPg.id, { onDelete: 'cascade' }),
  session_id: integerPg('session_id')
    .notNull()
    .references(() => curlingSessionsPg.id, { onDelete: 'cascade' }),
  payment_deadline_at: timestamp('payment_deadline_at', { withTimezone: false }).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  seasonSessionUnique: uniqueIndexPg('registration_payment_deadlines_season_session_unique').on(
    table.season_id,
    table.session_id,
  ),
  seasonIdx: indexPg('idx_registration_payment_deadlines_season_id').on(table.season_id),
  sessionIdx: indexPg('idx_registration_payment_deadlines_session_id').on(table.session_id),
}));

export const seasonMembershipsPg = pgTable('season_memberships', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  season_id: integerPg('season_id')
    .notNull()
    .references(() => curlingSeasonsPg.id, { onDelete: 'cascade' }),
  membership_type: textPg('membership_type').notNull().$type<SeasonMembershipTypeSqlite>(),
  starts_at: timestamp('starts_at', { withTimezone: false }).notNull(),
  ends_at: timestamp('ends_at', { withTimezone: false }).notNull(),
  source_registration_id: integerPg('source_registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  payment_order_id: integerPg('payment_order_id'),
  status: textPg('status').notNull().default('pending').$type<SeasonMembershipStatusSqlite>(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdx: indexPg('idx_season_memberships_member_id').on(table.member_id),
  seasonIdx: indexPg('idx_season_memberships_season_id').on(table.season_id),
}));

export const curlingIcePrivilegesPg = pgTable('curling_ice_privileges', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  season_id: integerPg('season_id')
    .notNull()
    .references(() => curlingSeasonsPg.id, { onDelete: 'cascade' }),
  session_id: integerPg('session_id')
    .notNull()
    .references(() => curlingSessionsPg.id, { onDelete: 'cascade' }),
  source_type: textPg('source_type').notNull().$type<IcePrivilegeSourceSqlite>(),
  source_registration_id: integerPg('source_registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  source_league_id: integerPg('source_league_id').references(() => leaguesPg.id, { onDelete: 'set null' }),
  status: textPg('status').notNull().default('pending').$type<IcePrivilegeRowStatusSqlite>(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdx: indexPg('idx_curling_ice_privileges_member_id').on(table.member_id),
}));

export const curlingSabbaticalSessionsPg = pgTable('curling_sabbatical_sessions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  sabbatical_id: integerPg('sabbatical_id')
    .notNull()
    .references(() => curlingLeagueSabbaticalsPg.id, { onDelete: 'cascade' }),
  league_id: integerPg('league_id')
    .notNull()
    .references(() => leaguesPg.id, { onDelete: 'restrict' }),
  registration_id: integerPg('registration_id').references(() => curlingRegistrationsPg.id, { onDelete: 'set null' }),
  fee_amount_minor: integerPg('fee_amount_minor').default(0).notNull(),
  payment_status: textPg('payment_status').notNull().default('unpaid'),
  starts_at: timestamp('starts_at', { withTimezone: false }),
  ends_at: timestamp('ends_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  sabIdx: indexPg('idx_curling_sabbatical_sessions_sabbatical_id').on(table.sabbatical_id),
}));

export const waitlistEntriesPg = pgTable('waitlist_entries', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'cascade' }),
  waitlist_id: integerPg('waitlist_id')
    .notNull()
    .references(() => leagueWaitlistsPg.id, { onDelete: 'cascade' }),
  source_registration_id: integerPg('source_registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  team_roster_text: textPg('team_roster_text'),
  team_roster_placements: textPg('team_roster_placements'),
  position_sort_key: textPg('position_sort_key').notNull(),
  joined_at: timestamp('joined_at', { withTimezone: false }).notNull(),
  decline_count: integerPg('decline_count').default(0).notNull(),
  /** Rank of this league on the registrant's priority list at submit. */
  priority_rank: integerPg('priority_rank'),
  /** How many leagues the registrant wants in total, snapshotted at submit. */
  desired_league_count: integerPg('desired_league_count'),
  status: textPg('status').notNull().default('active').$type<WaitlistEntryStatusSqlite>(),
  rolled_over_from_waitlist_entry_id: integerPg('rolled_over_from_waitlist_entry_id'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  waitlistIdx: indexPg('idx_waitlist_entries_waitlist_id').on(table.waitlist_id),
  memberIdx: indexPg('idx_waitlist_entries_member_id').on(table.member_id),
  statusIdx: indexPg('idx_waitlist_entries_status').on(table.status),
  posIdx: indexPg('idx_waitlist_entries_position_sort_key').on(table.position_sort_key),
  joinedIdx: indexPg('idx_waitlist_entries_joined_at').on(table.joined_at),
  sourceRegIdx: indexPg('idx_waitlist_entries_source_registration_id').on(table.source_registration_id),
  priorityRankIdx: indexPg('idx_waitlist_entries_priority_rank').on(table.priority_rank),
  activeMemberWaitlistPartial: uniqueIndexPg('idx_waitlist_entries_active_member_waitlist').on(
    table.member_id,
    table.waitlist_id
  ).where(eq(table.status, 'active')),
}));

export const waitlistOffersPg = pgTable('waitlist_offers', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  waitlist_entry_id: integerPg('waitlist_entry_id')
    .notNull()
    .references(() => waitlistEntriesPg.id, { onDelete: 'cascade' }),
  league_id: integerPg('league_id')
    .notNull()
    .references(() => leaguesPg.id, { onDelete: 'restrict' }),
  member_id: integerPg('member_id')
    .notNull()
    .references(() => membersPg.id, { onDelete: 'restrict' }),
  offer_type: textPg('offer_type').notNull().$type<WaitlistOfferKindSqlite>(),
  status: textPg('status').notNull().default('pending').$type<WaitlistOfferStatusSqlite>(),
  offered_at: timestamp('offered_at', { withTimezone: false }).notNull(),
  expires_at: timestamp('expires_at', { withTimezone: false }).notNull(),
  responded_at: timestamp('responded_at', { withTimezone: false }),
  response_source: textPg('response_source'),
  response_token: textPg('response_token'),
  offered_by_member_id: integerPg('offered_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  source_registration_id: integerPg('source_registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  payment_link_id: textPg('payment_link_id'),
  cancellation_reason: textPg('cancellation_reason'),
  staff_notes: textPg('staff_notes'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  entryIdx: indexPg('idx_waitlist_offers_waitlist_entry_id').on(table.waitlist_entry_id),
  leagueIdx: indexPg('idx_waitlist_offers_league_id').on(table.league_id),
  memberIdx: indexPg('idx_waitlist_offers_member_id').on(table.member_id),
  statusIdx: indexPg('idx_waitlist_offers_status').on(table.status),
  expiresIdx: indexPg('idx_waitlist_offers_expires_at').on(table.expires_at),
  responseTokenIdx: uniqueIndexPg('idx_waitlist_offers_response_token').on(table.response_token),
}));

export const waitlistAuditEventsPg = pgTable('waitlist_audit_events', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  waitlist_entry_id: integerPg('waitlist_entry_id').references(() => waitlistEntriesPg.id, {
    onDelete: 'set null',
  }),
  league_id: integerPg('league_id').references(() => leaguesPg.id, { onDelete: 'set null' }),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  actor_member_id: integerPg('actor_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  source: textPg('source').notNull().$type<WaitlistAuditSourceSqlite>(),
  action: textPg('action').notNull().$type<WaitlistAuditActionSqlite>(),
  reason: textPg('reason'),
  before_json: jsonb('before_json'),
  after_json: jsonb('after_json'),
  metadata_json: jsonb('metadata_json'),
  created_at: timestamp('created_at', { withTimezone: false }).notNull(),
}, (table) => ({
  entryIdx: indexPg('idx_waitlist_audit_events_waitlist_entry_id').on(table.waitlist_entry_id),
  leagueIdx: indexPg('idx_waitlist_audit_events_league_id').on(table.league_id),
  memberIdx: indexPg('idx_waitlist_audit_events_member_id').on(table.member_id),
  actorIdx: indexPg('idx_waitlist_audit_events_actor_member_id').on(table.actor_member_id),
  createdIdx: indexPg('idx_waitlist_audit_events_created_at').on(table.created_at),
  actionIdx: indexPg('idx_waitlist_audit_events_action').on(table.action),
}));

export const registrationOutboundMessagesPg = pgTable('registration_outbound_messages', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  message_type: textPg('message_type').notNull().$type<RegistrationCommunicationMessageTypeSqlite>(),
  recipient_email: textPg('recipient_email').notNull(),
  recipient_member_id: integerPg('recipient_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  registration_id: integerPg('registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  waitlist_offer_id: integerPg('waitlist_offer_id').references(() => waitlistOffersPg.id, {
    onDelete: 'set null',
  }),
  waitlist_entry_id: integerPg('waitlist_entry_id').references(() => waitlistEntriesPg.id, {
    onDelete: 'set null',
  }),
  resend_of_message_id: integerPg('resend_of_message_id'),
  subject: textPg('subject').notNull(),
  html_body: textPg('html_body').notNull(),
  text_body: textPg('text_body').notNull(),
  payload_json: jsonb('payload_json'),
  delivery_status: textPg('delivery_status').notNull().default('pending').$type<RegistrationCommunicationDeliveryStatusSqlite>(),
  provider_message_id: textPg('provider_message_id'),
  error_detail: textPg('error_detail'),
  sent_at: timestamp('sent_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  regCreatedIdx: indexPg('idx_registration_outbound_messages_registration_created').on(table.registration_id, table.created_at),
  offerIdx: indexPg('idx_registration_outbound_messages_waitlist_offer').on(table.waitlist_offer_id),
  entryIdx: indexPg('idx_registration_outbound_messages_waitlist_entry').on(table.waitlist_entry_id),
  recipientIdx: indexPg('idx_registration_outbound_messages_recipient_member').on(table.recipient_member_id),
  statusIdx: indexPg('idx_registration_outbound_messages_delivery_status').on(table.delivery_status),
  messageTypeIdx: indexPg('idx_registration_outbound_messages_type').on(table.message_type),
}));

export const leagueDrawTimesPg = pgTable('league_draw_times', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  draw_time: time('draw_time').notNull(),
  /** Minutes before this regular draw that ice preparation begins. 0 means none. */
  ice_prep_minutes: integerPg('ice_prep_minutes').notNull().default(0),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_draw_times_league_id').on(table.league_id),
}));

export const leagueExceptionsPg = pgTable('league_exceptions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  exception_date: date('exception_date').notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_exceptions_league_id').on(table.league_id),
  uniqueLeagueExceptionDate: uniqueIndexPg('league_exceptions_league_id_exception_date_unique').on(table.league_id, table.exception_date),
}));

export const sheetsPg = pgTable('sheets', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  is_active: integerPg('is_active').default(1).notNull(),
  /** Preset key (`red`, `yellow`, `dark_blue`, `blue`, `green`) or `#RRGGBB`. */
  stone_color_1: textPg('stone_color_1').default('red').notNull(),
  /** Preset key (`red`, `yellow`, `dark_blue`, `blue`, `green`) or `#RRGGBB`. */
  stone_color_2: textPg('stone_color_2').default('yellow').notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  uniqueName: uniqueIndexPg('sheets_name_unique').on(table.name),
  activeIdx: indexPg('idx_sheets_is_active').on(table.is_active),
  sortIdx: indexPg('idx_sheets_sort_order').on(table.sort_order),
}));

export const leagueExtraDrawsPg = pgTable('league_extra_draws', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  draw_date: date('draw_date').notNull(),
  draw_time: time('draw_time').notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_extra_draws_league_id').on(table.league_id),
  dateTimeIdx: indexPg('idx_league_extra_draws_date_time').on(table.league_id, table.draw_date, table.draw_time),
  uniqueDraw: uniqueIndexPg('league_extra_draws_league_id_date_time_unique').on(
    table.league_id,
    table.draw_date,
    table.draw_time
  ),
}));

export const drawSheetAvailabilityPg = pgTable('draw_sheet_availability', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  draw_date: date('draw_date').notNull(),
  draw_time: time('draw_time').notNull(),
  sheet_id: integerPg('sheet_id').notNull().references(() => sheetsPg.id, { onDelete: 'cascade' }),
  is_available: integerPg('is_available').default(1).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_draw_sheet_availability_league_id').on(table.league_id),
  drawIdx: indexPg('idx_draw_sheet_availability_draw').on(table.league_id, table.draw_date, table.draw_time),
  sheetIdx: indexPg('idx_draw_sheet_availability_sheet_id').on(table.sheet_id),
  uniqueDrawSheet: uniqueIndexPg('draw_sheet_availability_unique').on(
    table.league_id,
    table.draw_date,
    table.draw_time,
    table.sheet_id
  ),
}));

export const leagueDivisionsPg = pgTable('league_divisions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  name: textPg('name').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  is_default: integerPg('is_default').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_divisions_league_id').on(table.league_id),
  sortIdx: indexPg('idx_league_divisions_league_id_sort').on(table.league_id, table.sort_order),
  uniqueLeagueName: uniqueIndexPg('league_divisions_league_id_name_unique').on(table.league_id, table.name),
}));

export const leagueTeamsPg = pgTable('league_teams', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  division_id: integerPg('division_id').notNull().references(() => leagueDivisionsPg.id, { onDelete: 'cascade' }),
  name: textPg('name'),
  prefer_late_draw: integerPg('prefer_late_draw').default(0).notNull(),
  prefer_early_draw: integerPg('prefer_early_draw').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_teams_league_id').on(table.league_id),
  divisionIdIdx: indexPg('idx_league_teams_division_id').on(table.division_id),
}));

export const gamesPg = pgTable('games', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  team1_id: integerPg('team1_id').notNull().references(() => leagueTeamsPg.id, { onDelete: 'restrict' }),
  team2_id: integerPg('team2_id').notNull().references(() => leagueTeamsPg.id, { onDelete: 'restrict' }),
  game_date: date('game_date'),
  game_time: time('game_time'),
  sheet_id: integerPg('sheet_id').references(() => sheetsPg.id, { onDelete: 'set null' }),
  status: textPg('status').default('unscheduled').notNull().$type<'scheduled' | 'unscheduled'>(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_games_league_id').on(table.league_id),
  team1Idx: indexPg('idx_games_team1_id').on(table.team1_id),
  team2Idx: indexPg('idx_games_team2_id').on(table.team2_id),
  sheetIdx: indexPg('idx_games_sheet_id').on(table.sheet_id),
  leagueScheduleIdx: indexPg('idx_games_league_date_time').on(table.league_id, table.game_date, table.game_time),
  sheetScheduleIdx: uniqueIndexPg('games_sheet_date_time_unique').on(table.sheet_id, table.game_date, table.game_time),
}));

export const leagueSettingsPg = pgTable('league_settings', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  head_to_head_first: integerPg('head_to_head_first').default(0).notNull(),
  result_labels: textPg('result_labels'),
  collect_bye_requests: integerPg('collect_bye_requests').default(1).notNull(),
  points_possible_per_game: integerPg('points_possible_per_game'),
  rank_by_points_percentage: integerPg('rank_by_points_percentage').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_settings_league_id').on(table.league_id),
  uniqueLeague: uniqueIndexPg('league_settings_league_id_unique').on(table.league_id),
}));

export const teamByeRequestsPg = pgTable('team_bye_requests', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  team_id: integerPg('team_id').notNull().references(() => leagueTeamsPg.id, { onDelete: 'cascade' }),
  draw_date: date('draw_date').notNull(),
  priority: integerPg('priority').notNull(),
  note: textPg('note'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  teamIdIdx: indexPg('idx_team_bye_requests_team_id').on(table.team_id),
  drawDateIdx: indexPg('idx_team_bye_requests_draw_date').on(table.draw_date),
}));

export const gameResultsPg = pgTable('game_results', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  game_id: integerPg('game_id').notNull().references(() => gamesPg.id, { onDelete: 'cascade' }),
  team_id: integerPg('team_id').notNull().references(() => leagueTeamsPg.id, { onDelete: 'cascade' }),
  result_order: integerPg('result_order').notNull(),
  value: integerPg('value').notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  gameIdIdx: indexPg('idx_game_results_game_id').on(table.game_id),
  teamIdIdx: indexPg('idx_game_results_team_id').on(table.team_id),
  standingsIdx: indexPg('idx_game_results_game_team').on(table.game_id, table.team_id),
}));

export const gameLineupsPg = pgTable('game_lineups', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  game_id: integerPg('game_id').notNull().references(() => gamesPg.id, { onDelete: 'cascade' }),
  team_id: integerPg('team_id').notNull().references(() => leagueTeamsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  role: textPg('role').notNull().$type<'lead' | 'second' | 'third' | 'fourth' | 'player1' | 'player2'>(),
  is_spare: integerPg('is_spare').default(0).notNull(),
  sparing_for_member_id: integerPg('sparing_for_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  gameIdIdx: indexPg('idx_game_lineups_game_id').on(table.game_id),
  teamIdIdx: indexPg('idx_game_lineups_team_id').on(table.team_id),
  memberIdIdx: indexPg('idx_game_lineups_member_id').on(table.member_id),
  statsIdx: indexPg('idx_game_lineups_member_stats').on(table.member_id),
}));

export const teamMembersPg = pgTable('team_members', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  team_id: integerPg('team_id').notNull().references(() => leagueTeamsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  role: textPg('role').notNull().$type<'lead' | 'second' | 'third' | 'fourth' | 'player1' | 'player2'>(),
  is_skip: integerPg('is_skip').default(0).notNull(),
  is_vice: integerPg('is_vice').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  teamIdIdx: indexPg('idx_team_members_team_id').on(table.team_id),
  memberIdIdx: indexPg('idx_team_members_member_id').on(table.member_id),
  uniqueTeamMember: uniqueIndexPg('team_members_team_id_member_id_unique').on(table.team_id, table.member_id),
}));

export const leagueMemberRolesPg = pgTable('league_member_roles', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  league_id: integerPg('league_id').references(() => leaguesPg.id, { onDelete: 'cascade' }),
  role: textPg('role').notNull().$type<'league_manager' | 'league_administrator'>(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdIdx: indexPg('idx_league_member_roles_member_id').on(table.member_id),
  leagueIdIdx: indexPg('idx_league_member_roles_league_id').on(table.league_id),
  uniqueMemberLeagueRole: uniqueIndexPg('league_member_roles_member_id_league_id_role_unique').on(
    table.member_id,
    table.league_id,
    table.role
  ),
}));

export const leagueRosterPg = pgTable('league_roster', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  source_registration_id: integerPg('source_registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  placement_type: textPg('placement_type').$type<LeagueRosterPlacementTypeSqlite>(),
  is_temporary_sabbatical_fill: integerPg('is_temporary_sabbatical_fill').default(0).notNull(),
  related_sabbatical_id: integerPg('related_sabbatical_id').references(() => curlingLeagueSabbaticalsPg.id, {
    onDelete: 'set null',
  }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_roster_league_id').on(table.league_id),
  memberIdIdx: indexPg('idx_league_roster_member_id').on(table.member_id),
  uniqueLeagueMember: uniqueIndexPg('league_roster_league_id_member_id_unique').on(table.league_id, table.member_id),
}));

/** TLINE points ledger for play-in based leagues; a member's effective points = sum of rows for the league. */
export const leagueEntryPointsPg = pgTable('league_entry_points', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  /** Points in half-point units (e.g. 39 = 19.5) to avoid floating point issues. */
  points_half: integerPg('points_half').default(0).notNull(),
  /** Whether this row marks the member as having played in the league's prior-season sessions (playdown losers get points but are not "returning"). */
  counts_as_returning: integerPg('counts_as_returning').default(0).notNull(),
  source: textPg('source').notNull().default('manual').$type<LeagueEntryPointsSourceSqlite>(),
  notes: textPg('notes'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_entry_points_league_id').on(table.league_id),
  memberIdIdx: indexPg('idx_league_entry_points_member_id').on(table.member_id),
  leagueMemberIdx: indexPg('idx_league_entry_points_league_member').on(table.league_id, table.member_id),
}));

/** Declared entry team for a play-in based league; persists across teammates' registrations. */
export const leagueEntryTeamsPg = pgTable('league_entry_teams', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  name: textPg('name'),
  status: textPg('status').notNull().default('pending').$type<LeagueEntryTeamStatusSqlite>(),
  created_from_registration_id: integerPg('created_from_registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  notes: textPg('notes'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  leagueIdIdx: indexPg('idx_league_entry_teams_league_id').on(table.league_id),
  statusIdx: indexPg('idx_league_entry_teams_status').on(table.status),
}));

export const leagueEntryTeamMembersPg = pgTable('league_entry_team_members', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  entry_team_id: integerPg('entry_team_id').notNull().references(() => leagueEntryTeamsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'cascade' }),
  /** Free-text name for teammates without a member account yet (always 0 TLINE points). */
  pending_name: textPg('pending_name'),
  /** Set once this person submits their own registration naming this team. */
  source_registration_id: integerPg('source_registration_id').references(() => curlingRegistrationsPg.id, {
    onDelete: 'set null',
  }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  entryTeamIdx: indexPg('idx_league_entry_team_members_entry_team_id').on(table.entry_team_id),
  memberIdx: indexPg('idx_league_entry_team_members_member_id').on(table.member_id),
  uniqueTeamMember: uniqueIndexPg('league_entry_team_members_team_member_unique').on(table.entry_team_id, table.member_id),
}));

export const memberAvailabilityPg = pgTable('member_availability', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  league_id: integerPg('league_id').notNull().references(() => leaguesPg.id, { onDelete: 'cascade' }),
  available: integerPg('available').default(0).notNull(),
  can_skip: integerPg('can_skip').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdIdx: indexPg('idx_member_availability_member_id').on(table.member_id),
  leagueIdIdx: indexPg('idx_member_availability_league_id').on(table.league_id),
  uniqueMemberLeague: uniqueIndexPg('member_availability_member_id_league_id_unique').on(table.member_id, table.league_id),
}));

export const spareRequestsPg = pgTable('spare_requests', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  requester_id: integerPg('requester_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  league_id: integerPg('league_id').references(() => leaguesPg.id, { onDelete: 'set null' }),
  game_id: integerPg('game_id').references(() => gamesPg.id, { onDelete: 'set null' }),
  requested_for_name: textPg('requested_for_name').notNull(),
  requested_for_member_id: integerPg('requested_for_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  game_date: date('game_date').notNull(),
  game_time: time('game_time').notNull(),
  position: textPg('position').$type<'lead' | 'second' | 'vice' | 'skip' | null>(),
  message: textPg('message'),
  request_type: textPg('request_type').notNull().$type<'public' | 'private'>(),
  status: textPg('status').default('open').notNull().$type<'open' | 'filled' | 'cancelled'>(),
  filled_by_member_id: integerPg('filled_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  cancelled_by_member_id: integerPg('cancelled_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  filled_at: timestamp('filled_at', { withTimezone: false }),
  notification_generation: integerPg('notification_generation').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
  notifications_sent_at: timestamp('notifications_sent_at', { withTimezone: false }),
  had_cancellation: integerPg('had_cancellation').default(0).notNull(),
  notification_status: textPg('notification_status').$type<'in_progress' | 'completed' | 'paused' | null>(),
  next_notification_at: timestamp('next_notification_at', { withTimezone: false }),
  notification_paused: integerPg('notification_paused').default(0).notNull(),
  all_invites_declined_notified: integerPg('all_invites_declined_notified').default(0).notNull(),
  /** When public requests become visible on member dashboards (after bye priority window when applicable). */
  public_listing_at: timestamp('public_listing_at', { withTimezone: false }),
  /** Notification processor that owns the queued sends. Null means the default (deployed) processor. */
  notification_processor_id: textPg('notification_processor_id'),
}, (table) => ({
  requesterIdIdx: indexPg('idx_spare_requests_requester_id').on(table.requester_id),
  requestedForMemberIdIdx: indexPg('idx_spare_requests_requested_for_member_id').on(table.requested_for_member_id),
  cancelledByMemberIdIdx: indexPg('idx_spare_requests_cancelled_by_member_id').on(table.cancelled_by_member_id),
  leagueIdIdx: indexPg('idx_spare_requests_league_id').on(table.league_id),
  gameIdIdx: indexPg('idx_spare_requests_game_id').on(table.game_id),
  gameDateIdx: indexPg('idx_spare_requests_game_date').on(table.game_date),
  statusIdx: indexPg('idx_spare_requests_status').on(table.status),
}));

export const spareRequestInvitationsPg = pgTable('spare_request_invitations', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  spare_request_id: integerPg('spare_request_id').notNull().references(() => spareRequestsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  declined_at: timestamp('declined_at', { withTimezone: false }),
  decline_comment: textPg('decline_comment'),
}, (table) => ({
  requestIdIdx: indexPg('idx_spare_request_invitations_request_id').on(table.spare_request_id),
  memberIdIdx: indexPg('idx_spare_request_invitations_member_id').on(table.member_id),
  uniqueRequestMember: uniqueIndexPg('spare_request_invitations_spare_request_id_member_id_unique').on(table.spare_request_id, table.member_id),
}));

export const spareRequestCcsPg = pgTable('spare_request_ccs', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  spare_request_id: integerPg('spare_request_id').notNull().references(() => spareRequestsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  requestIdIdx: indexPg('idx_spare_request_ccs_request_id').on(table.spare_request_id),
  memberIdIdx: indexPg('idx_spare_request_ccs_member_id').on(table.member_id),
  uniqueRequestMember: uniqueIndexPg('spare_request_ccs_spare_request_id_member_id_unique').on(table.spare_request_id, table.member_id),
}));

export const spareResponsesPg = pgTable('spare_responses', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  spare_request_id: integerPg('spare_request_id').notNull().references(() => spareRequestsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  comment: textPg('comment'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  requestIdIdx: indexPg('idx_spare_responses_request_id').on(table.spare_request_id),
  memberIdIdx: indexPg('idx_spare_responses_member_id').on(table.member_id),
  uniqueRequestMember: uniqueIndexPg('spare_responses_spare_request_id_member_id_unique').on(table.spare_request_id, table.member_id),
}));

export const serverConfigPg = pgTable('server_config', {
  id: integerPg('id').primaryKey(),
  twilio_api_key_sid: textPg('twilio_api_key_sid'),
  twilio_api_key_secret: textPg('twilio_api_key_secret'),
  twilio_account_sid: textPg('twilio_account_sid'),
  twilio_campaign_sid: textPg('twilio_campaign_sid'),
  azure_connection_string: textPg('azure_connection_string'),
  azure_sender_email: textPg('azure_sender_email'),
  azure_sender_display_name: textPg('azure_sender_display_name'),
  dashboard_alert_title: textPg('dashboard_alert_title'),
  dashboard_alert_body: textPg('dashboard_alert_body'),
  dashboard_alert_expires_at: timestamp('dashboard_alert_expires_at', { withTimezone: false }),
  dashboard_alert_variant: textPg('dashboard_alert_variant'),
  dashboard_alert_icon: textPg('dashboard_alert_icon'),
  test_mode: integerPg('test_mode').default(0).notNull(),
  disable_email: integerPg('disable_email').default(0).notNull(),
  disable_sms: integerPg('disable_sms').default(0).notNull(),
  disable_user_login: integerPg('disable_user_login').default(0).notNull(),
  bypass_login_verification: integerPg('bypass_login_verification').default(0).notNull(),
  frontend_otel_enabled: integerPg('frontend_otel_enabled').default(1).notNull(),
  capture_frontend_logs: integerPg('capture_frontend_logs').default(1).notNull(),
  capture_backend_logs: integerPg('capture_backend_logs').default(1).notNull(),
  test_current_time: timestamp('test_current_time', { withTimezone: false }),
  notification_delay_seconds: integerPg('notification_delay_seconds').default(180).notNull(),
  spare_bye_priority_window_minutes: integerPg('spare_bye_priority_window_minutes').default(60).notNull(),
  spare_urgent_threshold_hours: integerPg('spare_urgent_threshold_hours').default(24).notNull(),
  spare_reissue_cooldown_hours: integerPg('spare_reissue_cooldown_hours').default(72).notNull(),
  session_token_ttl_minutes: integerPg('session_token_ttl_minutes').default(30).notNull(),
  refresh_token_ttl_days: integerPg('refresh_token_ttl_days').default(60).notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

export const spareRequestNotificationQueuePg = pgTable('spare_request_notification_queue', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  spare_request_id: integerPg('spare_request_id').notNull().references(() => spareRequestsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  queue_order: integerPg('queue_order').notNull(),
  /** 1 = notified in the immediate bye-priority batch before the 1-hour wait. */
  is_bye_priority: integerPg('is_bye_priority').default(0).notNull(),
  /** 1 = at least one email/SMS delivery claim succeeded. */
  was_delivered: integerPg('was_delivered').default(0).notNull(),
  claimed_at: timestamp('claimed_at', { withTimezone: false }),
  notified_at: timestamp('notified_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  requestIdIdx: indexPg('idx_notification_queue_request_id').on(table.spare_request_id),
  orderIdx: indexPg('idx_notification_queue_order').on(table.spare_request_id, table.queue_order),
  notifiedIdx: indexPg('idx_notification_queue_notified').on(table.spare_request_id, table.notified_at),
  claimedIdx: indexPg('idx_notification_queue_claimed').on(table.spare_request_id, table.claimed_at),
  uniqueRequestMember: uniqueIndexPg('spare_request_notification_queue_spare_request_id_member_id_unique').on(table.spare_request_id, table.member_id),
}));

export const spareRequestNotificationDeliveriesPg = pgTable('spare_request_notification_deliveries', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  spare_request_id: integerPg('spare_request_id').notNull().references(() => spareRequestsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  notification_generation: integerPg('notification_generation').notNull(),
  channel: textPg('channel').notNull().$type<'email' | 'sms'>(),
  kind: textPg('kind').notNull(),
  claimed_at: timestamp('claimed_at', { withTimezone: false }),
  sent_at: timestamp('sent_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  reqIdx: indexPg('idx_spare_request_notification_deliveries_req').on(table.spare_request_id),
  memberIdx: indexPg('idx_spare_request_notification_deliveries_member').on(table.member_id),
  claimedIdx: indexPg('idx_spare_request_notification_deliveries_claimed').on(table.spare_request_id, table.claimed_at),
  sentIdx: indexPg('idx_spare_request_notification_deliveries_sent').on(table.spare_request_id, table.sent_at),
  uniqueKey: uniqueIndexPg('spare_request_notification_deliveries_unique_key').on(
    table.spare_request_id,
    table.member_id,
    table.notification_generation,
    table.channel,
    table.kind
  ),
}));

export const feedbackPg = pgTable('feedback', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  category: textPg('category').notNull().$type<'suggestion' | 'problem' | 'question' | 'general'>(),
  body: textPg('body').notNull(),
  email: textPg('email'),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  page_path: textPg('page_path'),
  user_agent: textPg('user_agent'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  createdAtIdx: indexPg('idx_feedback_created_at').on(table.created_at),
  memberIdIdx: indexPg('idx_feedback_member_id').on(table.member_id),
  categoryIdx: indexPg('idx_feedback_category').on(table.category),
}));

export const observabilityEventsPg = pgTable('observability_events', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_type: textPg('event_type').notNull(),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  related_id: integerPg('related_id'),
  meta: textPg('meta'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  createdAtIdx: indexPg('idx_observability_events_created_at').on(table.created_at),
  eventTypeIdx: indexPg('idx_observability_events_event_type').on(table.event_type),
  memberIdIdx: indexPg('idx_observability_events_member_id').on(table.member_id),
}));

export const outboundEmailsPg = pgTable('outbound_emails', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  recipient_email: textPg('recipient_email').notNull(),
  recipient_name: textPg('recipient_name'),
  subject: textPg('subject').notNull(),
  html_body: textPg('html_body').notNull(),
  text_body: textPg('text_body'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  createdAtIdx: indexPg('idx_outbound_emails_created_at').on(table.created_at),
}));

export const paymentOrdersPg = pgTable('payment_orders', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  order_token: textPg('order_token').notNull().unique(),
  provider: textPg('provider').notNull().$type<'stripe' | 'paypal' | 'square'>(),
  subject_type: textPg('subject_type').notNull().$type<
    'donation' | 'membership' | 'event_registration' | 'curling_registration'
  >(),
  subject_id: integerPg('subject_id'),
  amount_minor: integerPg('amount_minor').notNull(),
  currency: textPg('currency').notNull().default('usd'),
  status: textPg('status')
    .notNull()
    .default('created')
    .$type<'created' | 'pending' | 'succeeded' | 'failed' | 'pending_refund' | 'refunded' | 'partially_refunded'>(),
  status_reason: textPg('status_reason'),
  provider_order_id: textPg('provider_order_id'),
  metadata: textPg('metadata'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  completed_at: timestamp('completed_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  statusIdx: indexPg('idx_payment_orders_status').on(table.status),
  subjectIdx: indexPg('idx_payment_orders_subject').on(table.subject_type, table.subject_id),
  providerOrderIdx: uniqueIndexPg('payment_orders_provider_provider_order_id_unique').on(table.provider, table.provider_order_id),
}));

export const paymentTransactionsPg = pgTable('payment_transactions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  payment_order_id: integerPg('payment_order_id').notNull().references(() => paymentOrdersPg.id, { onDelete: 'cascade' }),
  provider: textPg('provider').notNull().$type<'stripe' | 'paypal' | 'square'>(),
  provider_transaction_id: textPg('provider_transaction_id').notNull(),
  transaction_type: textPg('transaction_type').notNull().$type<'charge' | 'capture' | 'refund' | 'adjustment'>(),
  amount_minor: integerPg('amount_minor').notNull(),
  currency: textPg('currency').notNull().default('usd'),
  fee_minor: integerPg('fee_minor'),
  status: textPg('status')
    .notNull()
    .default('pending')
    .$type<'created' | 'pending' | 'succeeded' | 'failed' | 'pending_refund' | 'refunded' | 'partially_refunded'>(),
  occurred_at: timestamp('occurred_at', { withTimezone: false }),
  metadata: textPg('metadata'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  orderIdx: indexPg('idx_payment_transactions_order_id').on(table.payment_order_id),
  statusIdx: indexPg('idx_payment_transactions_status').on(table.status),
  providerTxnIdx: uniqueIndexPg('payment_transactions_provider_transaction_id_unique').on(
    table.provider,
    table.provider_transaction_id
  ),
}));

export const paymentEventsPg = pgTable('payment_events', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  provider: textPg('provider').notNull().$type<'stripe' | 'paypal' | 'square'>(),
  provider_event_id: textPg('provider_event_id').notNull(),
  event_type: textPg('event_type').notNull(),
  payment_order_id: integerPg('payment_order_id').references(() => paymentOrdersPg.id, { onDelete: 'set null' }),
  processing_status: textPg('processing_status')
    .notNull()
    .default('received')
    .$type<'received' | 'processed' | 'ignored' | 'failed'>(),
  processing_error: textPg('processing_error'),
  raw_payload: textPg('raw_payload').notNull(),
  received_at: timestamp('received_at', { withTimezone: false }).defaultNow().notNull(),
  processed_at: timestamp('processed_at', { withTimezone: false }),
}, (table) => ({
  providerEventIdx: uniqueIndexPg('payment_events_provider_event_unique').on(table.provider, table.provider_event_id),
  orderIdx: indexPg('idx_payment_events_order_id').on(table.payment_order_id),
  statusIdx: indexPg('idx_payment_events_processing_status').on(table.processing_status),
}));

export const refundsPg = pgTable('refunds', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  payment_order_id: integerPg('payment_order_id').notNull().references(() => paymentOrdersPg.id, { onDelete: 'cascade' }),
  payment_transaction_id: integerPg('payment_transaction_id').references(() => paymentTransactionsPg.id, { onDelete: 'set null' }),
  provider: textPg('provider').notNull().$type<'stripe' | 'paypal' | 'square'>(),
  amount_minor: integerPg('amount_minor').notNull(),
  currency: textPg('currency').notNull().default('usd'),
  reason: textPg('reason'),
  status: textPg('status')
    .notNull()
    .default('requested')
    .$type<'requested' | 'approved' | 'rejected' | 'processing' | 'succeeded' | 'failed'>(),
  requested_by_member_id: integerPg('requested_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  approved_by_member_id: integerPg('approved_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  provider_refund_id: textPg('provider_refund_id'),
  provider_response: textPg('provider_response'),
  processed_at: timestamp('processed_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  orderIdx: indexPg('idx_refunds_order_id').on(table.payment_order_id),
  statusIdx: indexPg('idx_refunds_status').on(table.status),
  providerRefundIdx: uniqueIndexPg('refunds_provider_refund_id_unique').on(table.provider, table.provider_refund_id),
}));

export const webhooksPg = pgTable('webhooks', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_type: textPg('event_type').notNull(),
  destination_url: textPg('destination_url').notNull(),
  secret: textPg('secret').notNull(),
  enabled: integerPg('enabled').default(1).notNull(),
  payload_format: textPg('payload_format').default('json').notNull(),
  slack_text_template: textPg('slack_text_template'),
  description: textPg('description'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  eventTypeIdx: indexPg('idx_webhooks_event_type').on(table.event_type),
  enabledIdx: indexPg('idx_webhooks_enabled').on(table.enabled),
}));

export const webhookDeliveriesPg = pgTable('webhook_deliveries', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  webhook_id: integerPg('webhook_id').notNull().references(() => webhooksPg.id, { onDelete: 'cascade' }),
  event_type: textPg('event_type').notNull(),
  payload: textPg('payload').notNull(),
  request_url: textPg('request_url').notNull(),
  response_status: integerPg('response_status'),
  success: integerPg('success').default(0).notNull(),
  error_message: textPg('error_message'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  webhookIdIdx: indexPg('idx_webhook_deliveries_webhook_id').on(table.webhook_id),
  createdAtIdx: indexPg('idx_webhook_deliveries_created_at').on(table.created_at),
}));

export const dailyActivityPg = pgTable('daily_activity', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  activity_date: textPg('activity_date').notNull(), // YYYY-MM-DD
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  uniqueMemberDay: uniqueIndexPg('daily_activity_member_id_activity_date_unique').on(table.member_id, table.activity_date),
  activityDateIdx: indexPg('idx_daily_activity_activity_date').on(table.activity_date),
  memberIdIdx: indexPg('idx_daily_activity_member_id').on(table.member_id),
}));

export const calendarEventsPg = pgTable('calendar_events', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  source: textPg('source').default('direct').notNull().$type<'direct'>(),
  type_id: textPg('type_id').notNull(),
  title: textPg('title').notNull(),
  start_dt: textPg('start_dt').notNull(),
  end_dt: textPg('end_dt').notNull(),
  all_day: integerPg('all_day').default(0).notNull(),
  recurrence_rule: textPg('recurrence_rule'),
  parent_event_id: integerPg('parent_event_id'),
  recurrence_date: textPg('recurrence_date'),
  description: textPg('description'),
  article_id: integerPg('article_id'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  startDtIdx: indexPg('idx_calendar_events_start_dt').on(table.start_dt),
  parentIdIdx: indexPg('idx_calendar_events_parent_id').on(table.parent_event_id),
  recurrenceIdx: indexPg('idx_calendar_events_recurrence_date').on(table.parent_event_id, table.recurrence_date),
}));

export const calendarEventLocationsPg = pgTable('calendar_event_locations', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => calendarEventsPg.id, { onDelete: 'cascade' }),
  location_type: textPg('location_type').notNull().$type<'sheet' | 'warm-room' | 'exterior' | 'offsite' | 'virtual'>(),
  sheet_id: integerPg('sheet_id').references(() => sheetsPg.id, { onDelete: 'cascade' }),
}, (table) => ({
  eventIdIdx: indexPg('idx_calendar_event_locations_event_id').on(table.event_id),
}));

export const calendarEventExceptionsPg = pgTable('calendar_event_exceptions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  parent_event_id: integerPg('parent_event_id').notNull().references(() => calendarEventsPg.id, { onDelete: 'cascade' }),
  exception_date: textPg('exception_date').notNull(),
}, (table) => ({
  parentIdIdx: indexPg('idx_calendar_event_exceptions_parent_id').on(table.parent_event_id),
  uniqueParentDate: uniqueIndexPg('calendar_event_exceptions_parent_date_unique').on(table.parent_event_id, table.exception_date),
}));

export const iceBookingsPg = pgTable('ice_bookings', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  sheet_id: integerPg('sheet_id').notNull().references(() => sheetsPg.id, { onDelete: 'cascade' }),
  start_dt: textPg('start_dt').notNull(),
  end_dt: textPg('end_dt').notNull(),
  purpose: textPg('purpose')
    .notNull()
    .$type<'practice' | 'makeup_game' | 'guests_new' | 'guests_experienced' | 'other'>(),
  purpose_other: textPg('purpose_other'),
  guest_names: textPg('guest_names'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdx: indexPg('idx_ice_bookings_member_id').on(table.member_id),
  sheetIdx: indexPg('idx_ice_bookings_sheet_id').on(table.sheet_id),
  rangeIdx: indexPg('idx_ice_bookings_sheet_range').on(table.sheet_id, table.start_dt, table.end_dt),
}));

// Articles (Markdown or HTML content, public pages)
export const articlesPg = pgTable('articles', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  title: textPg('title').notNull(),
  slug: textPg('slug').notNull().unique(),
  content_type: textPg('content_type').default('markdown').notNull(),
  content: textPg('content').notNull(),
  snippet: textPg('snippet'),
  featured: integerPg('featured').default(0).notNull(),
  featured_sort_order: integerPg('featured_sort_order').default(0).notNull(),
  published_at: timestamp('published_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
}, (table) => ({
  slugIdx: indexPg('idx_articles_slug').on(table.slug),
  featuredIdx: indexPg('idx_articles_featured').on(table.featured),
  publishedIdx: indexPg('idx_articles_published_at').on(table.published_at),
}));

export const articleVersionsPg = pgTable('article_versions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  article_id: integerPg('article_id').notNull().references(() => articlesPg.id, { onDelete: 'cascade' }),
  version_number: integerPg('version_number').notNull(),
  title: textPg('title').notNull(),
  slug: textPg('slug').notNull(),
  content_type: textPg('content_type').default('markdown').notNull(),
  content: textPg('content').notNull(),
  revision_note: textPg('revision_note'),
  is_small_edit: integerPg('is_small_edit').default(0).notNull(),
  snippet: textPg('snippet'),
  featured: integerPg('featured').default(0).notNull(),
  published_at: timestamp('published_at', { withTimezone: false }),
  saved_by_member_id: integerPg('saved_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  articleIdx: indexPg('idx_article_versions_article_id').on(table.article_id),
  articleVersionUnique: uniqueIndexPg('article_versions_article_id_version_number_unique').on(table.article_id, table.version_number),
  createdIdx: indexPg('idx_article_versions_created_at').on(table.created_at),
}));

// Site config (club branding, contact - public-facing)
export const siteConfigPg = pgTable('site_config', {
  id: integerPg('id').primaryKey(),
  club_name: textPg('club_name'),
  logo_url: textPg('logo_url'),
  wordmark_url: textPg('wordmark_url'),
  contact_email: textPg('contact_email'),
  contact_phone: textPg('contact_phone'),
  physical_address_line1: textPg('physical_address_line1'),
  physical_address_line2: textPg('physical_address_line2'),
  mailing_address_line1: textPg('mailing_address_line1'),
  mailing_address_line2: textPg('mailing_address_line2'),
  footer_markdown: textPg('footer_markdown'),
  hero_badge: textPg('hero_badge'),
  hero_title: textPg('hero_title'),
  hero_subtitle: textPg('hero_subtitle'),
  announcement_markdown: textPg('announcement_markdown'),
  announcement_expires_at: timestamp('announcement_expires_at', { withTimezone: false }),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

/** Singleton (id=1): facility building access code + member-facing instructions. */
export const buildingAccessConfigPg = pgTable('building_access_config', {
  id: integerPg('id').primaryKey(),
  access_code: textPg('access_code').default('').notNull(),
  content_type: textPg('content_type').default('markdown').notNull(), // 'markdown' | 'html'
  content: textPg('content').default('').notNull(),
  updated_by_member_id: integerPg('updated_by_member_id').references(() => membersPg.id, {
    onDelete: 'set null',
  }),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

// Club curling stones: identity, position history, and running-surface maintenance (public data)
export const curlingStonesPg = pgTable('curling_stones', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  wcf_registration_number: textPg('wcf_registration_number').notNull(),
  al_serial_number: textPg('al_serial_number').notNull(),
  notes: textPg('notes'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  uniqueWcf: uniqueIndexPg('curling_stones_wcf_registration_number_unique').on(table.wcf_registration_number),
  uniqueAl: uniqueIndexPg('curling_stones_al_serial_number_unique').on(table.al_serial_number),
}));

/** Append-only; a stone's current placement is its latest row by (effective_date, id). */
export const curlingStonePlacementsPg = pgTable('curling_stone_placements', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  stone_id: integerPg('stone_id').notNull().references(() => curlingStonesPg.id, { onDelete: 'cascade' }),
  sheet: textPg('sheet'), // 'A' | 'B' | 'C' | 'D'; null for spares and unassigned stones
  color: textPg('color'), // 'red' | 'yellow'; null for unassigned stones
  rock_number: integerPg('rock_number'), // 1-8; null for spares and unassigned stones
  side: textPg('side').notNull(), // 'A' | 'B' running surface in play
  effective_date: date('effective_date').notNull(),
  change_type: textPg('change_type').notNull(), // 'added' | 'moved' | 'swapped' | 'rotated' | 'flipped'
  related_stone_id: integerPg('related_stone_id').references(() => curlingStonesPg.id, { onDelete: 'set null' }),
  notes: textPg('notes'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  stoneIdx: indexPg('idx_curling_stone_placements_stone_id').on(table.stone_id, table.effective_date),
}));

export const curlingStoneMaintenancePg = pgTable('curling_stone_maintenance', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  stone_id: integerPg('stone_id').notNull().references(() => curlingStonesPg.id, { onDelete: 'cascade' }),
  activity_type: textPg('activity_type').notNull(), // 'texturing' | 'band_narrowing' | 'imprinting'
  side: textPg('side').notNull(), // 'A' | 'B'
  performed_on: date('performed_on').notNull(),
  passes: integerPg('passes'),
  rotations: integerPg('rotations'),
  sandpaper_grit: integerPg('sandpaper_grit'), // 60 | 80 | 100
  sandpaper_condition: textPg('sandpaper_condition'), // 'new' | 'used_once' | 'used_twice'
  band_width_1_mm: doublePrecision('band_width_1_mm'),
  band_width_2_mm: doublePrecision('band_width_2_mm'),
  band_width_3_mm: doublePrecision('band_width_3_mm'),
  band_width_4_mm: doublePrecision('band_width_4_mm'),
  comments: textPg('comments'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  stoneIdx: indexPg('idx_curling_stone_maintenance_stone_id').on(table.stone_id, table.performed_on),
}));

// Showcase images for homepage (URLs only)
export const publicContactRecipientsPg = pgTable('public_contact_recipients', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  slug: textPg('slug').notNull().unique(),
  label: textPg('label').notNull(),
  email: textPg('email').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  is_active: integerPg('is_active').default(1).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  slugIdx: indexPg('idx_public_contact_recipients_slug').on(table.slug),
  sortIdx: indexPg('idx_public_contact_recipients_sort_order').on(table.sort_order),
}));

/** Global member dashboard section order, visibility, and per-section config. */
export const dashboardSectionsPg = pgTable('dashboard_sections', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  key: textPg('key').notNull().unique(),
  label: textPg('label').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  is_enabled: integerPg('is_enabled').default(1).notNull(),
  config_json: jsonb('config_json').$type<Record<string, unknown>>().default(sql`'{}'::jsonb`).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  keyIdx: indexPg('idx_dashboard_sections_key').on(table.key),
  sortIdx: indexPg('idx_dashboard_sections_sort_order').on(table.sort_order),
}));

export const mailingListsPg = pgTable('mailing_lists', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  slug: textPg('slug').notNull().unique(),
  mautic_segment_id: integerPg('mautic_segment_id').notNull(),
  mautic_welcome_email_id: integerPg('mautic_welcome_email_id'),
  comments_recipient_email: textPg('comments_recipient_email'),
  name: textPg('name').notNull(),
  description: textPg('description').notNull(),
  include_questions_comments: integerPg('include_questions_comments').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  slugIdx: indexPg('idx_mailing_lists_slug').on(table.slug),
}));

/** Singleton row (id = 1) tracking the last admin-triggered Mautic membership segment sync. */
export const mauticMembershipSyncStatusPg = pgTable('mautic_membership_sync_status', {
  id: integerPg('id').primaryKey(),
  last_run_at: timestamp('last_run_at', { withTimezone: false }),
  last_run_status: textPg('last_run_status').$type<'success' | 'partial' | 'error'>(),
  last_run_summary: textPg('last_run_summary'),
  last_run_triggered_by_member_id: integerPg('last_run_triggered_by_member_id').references(
    () => membersPg.id,
    { onDelete: 'set null' },
  ),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

export const showcaseImagesPg = pgTable('showcase_images', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  url: textPg('url').notNull(),
  caption: textPg('caption'),
  sort_order: integerPg('sort_order').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  sortIdx: indexPg('idx_showcase_images_sort_order').on(table.sort_order),
}));

export const permalinksPg = pgTable('permalinks', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  slug: textPg('slug').notNull().unique(),
  label: textPg('label'),
  notes: textPg('notes'),
  destination_url: textPg('destination_url').notNull(),
  destination_may_change: integerPg('destination_may_change').default(0).notNull(),
  legacy_click_count: integerPg('legacy_click_count').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  slugIdx: indexPg('idx_permalinks_slug').on(table.slug),
}));

export const permalinkHitsPg = pgTable('permalink_hits', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  permalink_id: integerPg('permalink_id').notNull().references(() => permalinksPg.id, { onDelete: 'cascade' }),
  occurred_at: timestamp('occurred_at', { withTimezone: false }).defaultNow().notNull(),
  visitor_id: textPg('visitor_id').notNull(),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  referrer_domain: textPg('referrer_domain'),
}, (table) => ({
  permalinkIdx: indexPg('idx_permalink_hits_permalink_id').on(table.permalink_id),
  occurredIdx: indexPg('idx_permalink_hits_occurred_at').on(table.occurred_at),
}));

// Menu items for dynamic navigation (hierarchical)
export const menuItemsPg = pgTable('menu_items', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  menu_type: textPg('menu_type').default('navbar').notNull(),
  parent_id: integerPg('parent_id'),
  label: textPg('label').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  link_type: textPg('link_type').$type<'internal' | 'external' | 'separator'>(),
  url: textPg('url'),
  open_in_new_tab: integerPg('open_in_new_tab').default(0).notNull(),
  article_id: integerPg('article_id').references(() => articlesPg.id, { onDelete: 'set null' }),
  use_article_title_for_label: integerPg('use_article_title_for_label').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  menuTypeIdx: indexPg('idx_menu_items_menu_type').on(table.menu_type),
  parentIdIdx: indexPg('idx_menu_items_parent_id').on(table.parent_id),
  sortOrderIdx: indexPg('idx_menu_items_sort_order').on(table.sort_order),
  articleIdIdx: indexPg('idx_menu_items_article_id').on(table.article_id),
}));

export const filesPg = pgTable('files', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  storage_key: textPg('storage_key').notNull().unique(),
  original_filename: textPg('original_filename').notNull(),
  display_name: textPg('display_name'),
  description: textPg('description'),
  mime_type: textPg('mime_type').notNull(),
  byte_size: integerPg('byte_size').notNull(),
  visibility: textPg('visibility').default('public').notNull().$type<'public' | 'authenticated'>(),
  checksum_sha256: textPg('checksum_sha256'),
  thumbnail_storage_key: textPg('thumbnail_storage_key'),
  thumbnail_mime_type: textPg('thumbnail_mime_type'),
  thumbnail_byte_size: integerPg('thumbnail_byte_size'),
  thumbnail_checksum_sha256: textPg('thumbnail_checksum_sha256'),
  uploaded_by_member_id: integerPg('uploaded_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  suspected_orphan: integerPg('suspected_orphan').default(0).notNull(),
  last_referenced_at: timestamp('last_referenced_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  storageKeyIdx: uniqueIndexPg('files_storage_key_unique').on(table.storage_key),
  visibilityIdx: indexPg('idx_files_visibility').on(table.visibility),
  uploadedByIdx: indexPg('idx_files_uploaded_by_member_id').on(table.uploaded_by_member_id),
  createdAtIdx: indexPg('idx_files_created_at').on(table.created_at),
  suspectedOrphanIdx: indexPg('idx_files_suspected_orphan').on(table.suspected_orphan),
}));

export const sponsorshipLevelsPg = pgTable('sponsorship_levels', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  amount: integerPg('amount').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  sortIdx: indexPg('idx_sponsorship_levels_sort_order').on(table.sort_order),
  uniqueName: uniqueIndexPg('sponsorship_levels_name_unique').on(table.name),
}));

export const sponsorsPg = pgTable('sponsors', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  website_url: textPg('website_url').notNull(),
  logo_file_id: integerPg('logo_file_id').references(() => filesPg.id, { onDelete: 'set null' }),
  contact_name: textPg('contact_name'),
  contact_email: textPg('contact_email'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  nameIdx: indexPg('idx_sponsors_name').on(table.name),
}));

export const sponsorshipsPg = pgTable('sponsorships', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  sponsor_id: integerPg('sponsor_id').notNull().references(() => sponsorsPg.id, { onDelete: 'cascade' }),
  sponsorship_level_id: integerPg('sponsorship_level_id').notNull().references(() => sponsorshipLevelsPg.id, { onDelete: 'restrict' }),
  start_date: date('start_date'),
  end_date: date('end_date'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  sponsorIdx: indexPg('idx_sponsorships_sponsor_id').on(table.sponsor_id),
  levelIdx: indexPg('idx_sponsorships_sponsorship_level_id').on(table.sponsorship_level_id),
  datesIdx: indexPg('idx_sponsorships_dates').on(table.start_date, table.end_date),
}));

export const governanceSettingsPg = pgTable('governance_settings', {
  id: integerPg('id').primaryKey(),
  fiscal_year_start_mmdd: textPg('fiscal_year_start_mmdd').notNull(), // MM-DD
  board_turnover_mmdd: textPg('board_turnover_mmdd').notNull(), // MM-DD
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

export const governanceBoardMembersPg = pgTable('governance_board_members', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  public_email: textPg('public_email'),
  first_fiscal_year: integerPg('first_fiscal_year').notNull(),
  last_fiscal_year: integerPg('last_fiscal_year').notNull(),
  manual_inactive: integerPg('manual_inactive').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdx: indexPg('idx_governance_board_members_member_id').on(table.member_id),
  uniqueMember: uniqueIndexPg('governance_board_members_member_id_unique').on(table.member_id),
}));

export const governanceCommitteesPg = pgTable('governance_committees', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  contact_info: textPg('contact_info'),
  responsibilities: textPg('responsibilities'),
  board_liaison_board_member_id: integerPg('board_liaison_board_member_id').references(
    () => governanceBoardMembersPg.id,
    { onDelete: 'set null' }
  ),
  sort_order: integerPg('sort_order').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  uniqueName: uniqueIndexPg('governance_committees_name_unique').on(table.name),
  liaisonIdx: indexPg('idx_governance_committees_liaison_id').on(table.board_liaison_board_member_id),
  sortIdx: indexPg('idx_governance_committees_sort_order').on(table.sort_order),
}));

export const governanceCommitteeChairsPg = pgTable('governance_committee_chairs', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  committee_id: integerPg('committee_id').notNull().references(() => governanceCommitteesPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  public_email: textPg('public_email'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  committeeIdx: indexPg('idx_governance_committee_chairs_committee_id').on(table.committee_id),
  memberIdx: indexPg('idx_governance_committee_chairs_member_id').on(table.member_id),
  uniqueCommitteeMember: uniqueIndexPg('governance_committee_chairs_committee_id_member_id_unique').on(
    table.committee_id,
    table.member_id
  ),
}));

export const governanceBoardMemberCommitteesPg = pgTable('governance_board_member_committees', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  board_member_id: integerPg('board_member_id').notNull().references(() => governanceBoardMembersPg.id, { onDelete: 'cascade' }),
  committee_id: integerPg('committee_id').notNull().references(() => governanceCommitteesPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  boardMemberIdx: indexPg('idx_governance_board_member_committees_board_member_id').on(table.board_member_id),
  committeeIdx: indexPg('idx_governance_board_member_committees_committee_id').on(table.committee_id),
  uniqueBoardMemberCommittee: uniqueIndexPg('governance_board_member_committees_board_member_id_committee_id_unique').on(
    table.board_member_id,
    table.committee_id
  ),
}));

export const governanceOfficersPg = pgTable('governance_officers', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  position: textPg('position').notNull().$type<'president' | 'vice_president' | 'treasurer' | 'secretary'>(),
  board_member_id: integerPg('board_member_id').notNull().references(() => governanceBoardMembersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  uniquePosition: uniqueIndexPg('governance_officers_position_unique').on(table.position),
  uniqueBoardMember: uniqueIndexPg('governance_officers_board_member_id_unique').on(table.board_member_id),
  boardMemberIdx: indexPg('idx_governance_officers_board_member_id').on(table.board_member_id),
}));

/** Club board / AGM meeting minutes (date + document link + optional comment). */
export const boardMeetingMinutesPg = pgTable('board_meeting_minutes', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  meeting_date: date('meeting_date').notNull(),
  document_url: textPg('document_url').notNull(),
  comment: textPg('comment'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, {
    onDelete: 'set null',
  }),
  updated_by_member_id: integerPg('updated_by_member_id').references(() => membersPg.id, {
    onDelete: 'set null',
  }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  meetingDateIdx: indexPg('idx_board_meeting_minutes_meeting_date').on(table.meeting_date),
  documentUrlUnique: uniqueIndexPg('board_meeting_minutes_document_url_unique').on(table.document_url),
}));

// ========== Events System (PostgreSQL) ==========

export const eventCategoriesPg = pgTable('event_categories', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  slug: textPg('slug').notNull().unique(),
  description: textPg('description'),
  sort_order: integerPg('sort_order').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  slugIdx: uniqueIndexPg('event_categories_slug_unique_pg').on(table.slug),
}));

/** Named group of events between which registrations may move (linked sessions). */
export const eventTransferGroupsPg = pgTable('event_transfer_groups', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
});

export const eventsPg = pgTable('events', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  title: textPg('title').notNull(),
  slug: textPg('slug').notNull().unique(),
  article_id: integerPg('article_id').references(() => articlesPg.id, { onDelete: 'set null' }),
  image_file_id: integerPg('image_file_id').references(() => filesPg.id, { onDelete: 'set null' }),
  visibility: textPg('visibility').default('public').notNull().$type<EventVisibility>(),
  published: integerPg('published').default(0).notNull(),
  /** When 1, the event is featured on the public homepage. */
  featured: integerPg('featured').default(0).notNull(),
  featured_sort_order: integerPg('featured_sort_order').default(0).notNull(),
  capacity: integerPg('capacity'),
  fee_minor: integerPg('fee_minor').default(0).notNull(),
  member_fee_minor: integerPg('member_fee_minor'),
  currency: textPg('currency').default('usd').notNull(),
  registration_start: timestamp('registration_start', { withTimezone: false }),
  registration_cutoff: timestamp('registration_cutoff', { withTimezone: false }),
  cancellation_cutoff: timestamp('cancellation_cutoff', { withTimezone: false }),
  allow_group_registration: integerPg('allow_group_registration').default(0).notNull(),
  max_group_size: integerPg('max_group_size'),
  enable_waitlist: integerPg('enable_waitlist').default(1).notNull(),
  /** Optional public registration form label overrides for built-in contact fields. */
  contact_first_name_label: textPg('contact_first_name_label'),
  contact_last_name_label: textPg('contact_last_name_label'),
  contact_email_label: textPg('contact_email_label'),
  calendar_type_ids: textPg('calendar_type_ids').default('[]').notNull(),
  tournament_format: textPg('tournament_format'),
  /**
   * Bonspiel lineup source. `registrant` builds teams from registration data.
   * `coordinator` stores teams separately and assigns confirmed registrants.
   * Null when the event is not a bonspiel.
   */
  team_management: textPg('team_management'),
  tournament_teams_published: integerPg('tournament_teams_published').default(0).notNull(),
  tournament_draw_published: integerPg('tournament_draw_published').default(0).notNull(),
  tournament_draw_json: textPg('tournament_draw_json'),
  terms_article_id: integerPg('terms_article_id').references(() => articlesPg.id, { onDelete: 'set null' }),
  /** Square/QuickBooks line item name for event registration checkout; falls back to a generated label when unset. */
  payment_item_name: textPg('payment_item_name'),
  /** Email address for event inquiries and operational contact. */
  point_of_contact: textPg('point_of_contact').notNull(),
  /** When set, registrations may move to other events in the same transfer group. */
  transfer_group_id: integerPg('transfer_group_id').references(() => eventTransferGroupsPg.id, { onDelete: 'set null' }),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  /** When set, the event is archived (soft-deleted) and hidden from normal listings. */
  archived_at: timestamp('archived_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  slugIdx: uniqueIndexPg('events_slug_unique_pg').on(table.slug),
  publishedIdx: indexPg('idx_events_published').on(table.published),
  featuredIdx: indexPg('idx_events_featured').on(table.featured),
  visibilityIdx: indexPg('idx_events_visibility').on(table.visibility),
  archivedAtIdx: indexPg('idx_events_archived_at').on(table.archived_at),
  transferGroupIdx: indexPg('idx_events_transfer_group_id').on(table.transfer_group_id),
}));
export const eventTimespansPg = pgTable('event_timespans', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  start_dt: textPg('start_dt').notNull(),
  end_dt: textPg('end_dt').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
}, (table) => ({
  eventIdx: indexPg('idx_event_timespans_event_id').on(table.event_id),
  startIdx: indexPg('idx_event_timespans_start_dt').on(table.start_dt),
}));

export const eventLocationsPg = pgTable('event_locations', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  location_type: textPg('location_type').notNull().$type<'sheet' | 'warm-room' | 'exterior' | 'offsite' | 'virtual'>(),
  sheet_id: integerPg('sheet_id').references(() => sheetsPg.id, { onDelete: 'cascade' }),
}, (table) => ({
  eventIdx: indexPg('idx_event_locations_event_id').on(table.event_id),
}));

export const eventCategoryAssignmentsPg = pgTable('event_category_assignments', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  category_id: integerPg('category_id').notNull().references(() => eventCategoriesPg.id, { onDelete: 'cascade' }),
}, (table) => ({
  eventIdx: indexPg('idx_event_category_assignments_event_id').on(table.event_id),
  categoryIdx: indexPg('idx_event_category_assignments_category_id').on(table.category_id),
  uniqueAssignment: uniqueIndexPg('event_category_assignments_event_category_unique_pg').on(table.event_id, table.category_id),
}));

export const eventOwnersPg = pgTable('event_owners', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  eventIdx: indexPg('idx_event_owners_event_id').on(table.event_id),
  memberIdx: indexPg('idx_event_owners_member_id').on(table.member_id),
  uniqueOwner: uniqueIndexPg('event_owners_event_member_unique_pg').on(table.event_id, table.member_id),
}));

export const eventRegistrationFieldsPg = pgTable('event_registration_fields', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  /** Stable identity across linked/duplicated events for registration value remapping. */
  field_key: textPg('field_key').notNull(),
  label: textPg('label').notNull(),
  field_type: textPg('field_type').notNull().$type<EventFieldType>(),
  scope: textPg('scope').default('group').notNull().$type<EventFieldScope>(),
  required: integerPg('required').default(0).notNull(),
  options: textPg('options'),
  sort_order: integerPg('sort_order').default(0).notNull(),
}, (table) => ({
  eventIdx: indexPg('idx_event_registration_fields_event_id').on(table.event_id),
  eventFieldKeyIdx: uniqueIndexPg('event_registration_fields_event_field_key_unique_pg').on(table.event_id, table.field_key),
}));
export const eventRegistrationsPg = pgTable('event_registrations', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  contact_name: textPg('contact_name').notNull(),
  contact_email: textPg('contact_email').notNull(),
  status: textPg('status').default('pending_payment').notNull().$type<EventRegistrationStatus>(),
  group_size: integerPg('group_size').default(1).notNull(),
  payment_order_id: integerPg('payment_order_id'),
  special_link_id: integerPg('special_link_id'),
  waitlist_position: integerPg('waitlist_position'),
  access_token: textPg('access_token'),
  registered_at: timestamp('registered_at', { withTimezone: false }).defaultNow().notNull(),
  cancelled_at: timestamp('cancelled_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  eventIdx: indexPg('idx_event_registrations_event_id').on(table.event_id),
  memberIdx: indexPg('idx_event_registrations_member_id').on(table.member_id),
  statusIdx: indexPg('idx_event_registrations_status').on(table.status),
  accessTokenIdx: uniqueIndexPg('event_registrations_access_token_unique').on(table.access_token),
}));

export const eventWaitlistOffersPg = pgTable('event_waitlist_offers', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  registration_id: integerPg('registration_id').notNull().references(() => eventRegistrationsPg.id, { onDelete: 'cascade' }),
  status: textPg('status').notNull().default('pending').$type<EventWaitlistOfferStatus>(),
  declined_by: textPg('declined_by').$type<EventWaitlistOfferDeclinedBy>(),
  respond_by_days: integerPg('respond_by_days').notNull(),
  expires_at: timestamp('expires_at', { withTimezone: false }).notNull(),
  response_token: textPg('response_token').notNull(),
  payment_order_id: integerPg('payment_order_id'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  resolved_at: timestamp('resolved_at', { withTimezone: false }),
}, (table) => ({
  eventIdx: indexPg('idx_event_waitlist_offers_event_id').on(table.event_id),
  registrationIdx: indexPg('idx_event_waitlist_offers_registration_id').on(table.registration_id),
  statusIdx: indexPg('idx_event_waitlist_offers_status').on(table.status),
  expiresIdx: indexPg('idx_event_waitlist_offers_expires_at').on(table.expires_at),
  responseTokenIdx: uniqueIndexPg('idx_event_waitlist_offers_response_token').on(table.response_token),
}));

export const eventRegistrationMembersPg = pgTable('event_registration_members', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  registration_id: integerPg('registration_id').notNull().references(() => eventRegistrationsPg.id, { onDelete: 'cascade' }),
  name: textPg('name').notNull(),
  email: textPg('email'),
  sort_order: integerPg('sort_order').default(0).notNull(),
}, (table) => ({
  registrationIdx: indexPg('idx_event_registration_members_registration_id').on(table.registration_id),
}));

export const eventRegistrationFieldValuesPg = pgTable('event_registration_field_values', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  registration_id: integerPg('registration_id').notNull().references(() => eventRegistrationsPg.id, { onDelete: 'cascade' }),
  field_id: integerPg('field_id').notNull().references(() => eventRegistrationFieldsPg.id, { onDelete: 'cascade' }),
  registration_member_id: integerPg('registration_member_id').references(() => eventRegistrationMembersPg.id, { onDelete: 'cascade' }),
  value: textPg('value'),
}, (table) => ({
  registrationIdx: indexPg('idx_event_reg_field_values_registration_id').on(table.registration_id),
  fieldIdx: indexPg('idx_event_reg_field_values_field_id').on(table.field_id),
}));

export const eventSpecialLinksPg = pgTable('event_special_links', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  token: textPg('token').notNull().unique(),
  label: textPg('label'),
  override_fee_minor: integerPg('override_fee_minor'),
  max_group_size: integerPg('max_group_size'),
  bypass_capacity: integerPg('bypass_capacity').default(0).notNull(),
  ignore_registration_dates: integerPg('ignore_registration_dates').default(0).notNull(),
  used: integerPg('used').default(0).notNull(),
  invalidated: integerPg('invalidated').default(0).notNull(),
  used_by_registration_id: integerPg('used_by_registration_id').references(() => eventRegistrationsPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  eventIdx: indexPg('idx_event_special_links_event_id').on(table.event_id),
  tokenIdx: uniqueIndexPg('event_special_links_token_unique_pg').on(table.token),
}));

/** Staff-built bonspiel team. Used when events.team_management is `coordinator`. */
export const eventCoordinatorTeamsPg = pgTable('event_coordinator_teams', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  event_id: integerPg('event_id').notNull().references(() => eventsPg.id, { onDelete: 'cascade' }),
  team_name: textPg('team_name').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  eventIdx: indexPg('idx_event_coordinator_teams_event_id').on(table.event_id),
}));

/** One lineup position on a coordinator-built team. Null registration_id is a vacant spot. */
export const eventCoordinatorTeamSlotsPg = pgTable('event_coordinator_team_slots', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  team_id: integerPg('team_id').notNull().references(() => eventCoordinatorTeamsPg.id, { onDelete: 'cascade' }),
  slot_code: textPg('slot_code').notNull(),
  registration_id: integerPg('registration_id').references(() => eventRegistrationsPg.id, { onDelete: 'set null' }),
}, (table) => ({
  teamIdx: indexPg('idx_event_coordinator_team_slots_team_id').on(table.team_id),
  registrationIdx: indexPg('idx_event_coordinator_team_slots_registration_id').on(table.registration_id),
  teamSlotUnique: uniqueIndexPg('event_coordinator_team_slots_team_slot_unique_pg').on(table.team_id, table.slot_code),
  registrationUnique: uniqueIndexPg('event_coordinator_team_slots_registration_unique_pg').on(table.registration_id),
}));

export const volunteerProgramsPg = pgTable('volunteer_programs', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  title: textPg('title').notNull(),
  slug: textPg('slug').notNull(),
  description: textPg('description'),
  point_of_contact: textPg('point_of_contact').notNull(),
  location: textPg('location'),
  start_date: date('start_date'), // YYYY-MM-DD, optional — used to auto-fill shift dates
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  published: integerPg('published').default(0).notNull(),
  /** Hidden from sign-up lists. Direct access requires `share_token` on the URL. */
  unlisted: integerPg('unlisted').default(0).notNull(),
  /** Unguessable token required on the URL while the program is unlisted. */
  share_token: textPg('share_token'),
  feature_on_dashboard: integerPg('feature_on_dashboard').default(1).notNull(),
  public_signups: integerPg('public_signups').default(0).notNull(),
  /** volunteering = club volunteer work; general = other sign-ups that reuse this system. */
  signup_kind: textPg('signup_kind').default('volunteering').notNull(),
  priority: integerPg('priority'),
  archived_at: timestamp('archived_at', { withTimezone: false }),
  /** Free-form (`direct`) calendar event this sign-up is linked from. */
  calendar_event_id: integerPg('calendar_event_id').references(() => calendarEventsPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  createdByIdx: indexPg('idx_volunteer_programs_created_by').on(table.created_by_member_id),
  slugUnique: uniqueIndexPg('volunteer_programs_slug_unique').on(table.slug),
  publishedIdx: indexPg('idx_volunteer_programs_published').on(table.published),
  shareTokenUnique: uniqueIndexPg('volunteer_programs_share_token_unique').on(table.share_token),
  featureOnDashboardIdx: indexPg('idx_volunteer_programs_feature_on_dashboard').on(table.feature_on_dashboard),
  publicSignupsIdx: indexPg('idx_volunteer_programs_public_signups').on(table.public_signups),
  signupKindIdx: indexPg('idx_volunteer_programs_signup_kind').on(table.signup_kind),
  archivedAtIdx: indexPg('idx_volunteer_programs_archived_at').on(table.archived_at),
  calendarEventUnique: uniqueIndexPg('volunteer_programs_calendar_event_id_unique').on(table.calendar_event_id),
}));

export const volunteerProgramManagersPg = pgTable('volunteer_program_managers', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  program_id: integerPg('program_id').notNull().references(() => volunteerProgramsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  programIdx: indexPg('idx_volunteer_program_managers_program_id').on(table.program_id),
  memberIdx: indexPg('idx_volunteer_program_managers_member_id').on(table.member_id),
  uniqueManager: uniqueIndexPg('volunteer_program_managers_program_member_unique_pg').on(
    table.program_id,
    table.member_id
  ),
}));

export const donationCollectionsPg = pgTable('donation_collections', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  slug: textPg('slug').notNull(),
  cause_name: textPg('cause_name').notNull(),
  description: textPg('description'),
  start_date: date('start_date').notNull(),
  end_date: date('end_date').notNull(),
  minimum_amount_minor: integerPg('minimum_amount_minor').default(100).notNull(),
  /** JSON array of clickable donation amounts, in minor units. */
  suggested_amounts_minor: textPg('suggested_amounts_minor').default('[2500,5000,10000,25000,50000]').notNull(),
  /** Square/QuickBooks line item name; falls back to a generated label when unset. */
  payment_item_name: textPg('payment_item_name'),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  slugUnique: uniqueIndexPg('donation_collections_slug_unique').on(table.slug),
  endDateIdx: indexPg('idx_donation_collections_end_date').on(table.end_date),
  createdByIdx: indexPg('idx_donation_collections_created_by').on(table.created_by_member_id),
}));

export const donationCollectionManagersPg = pgTable('donation_collection_managers', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  collection_id: integerPg('collection_id').notNull().references(() => donationCollectionsPg.id, { onDelete: 'cascade' }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  collectionIdx: indexPg('idx_donation_collection_managers_collection_id').on(table.collection_id),
  memberIdx: indexPg('idx_donation_collection_managers_member_id').on(table.member_id),
  uniqueManager: uniqueIndexPg('donation_collection_managers_collection_member_unique_pg').on(
    table.collection_id,
    table.member_id
  ),
}));

export const volunteerCredentialsPg = pgTable('volunteer_credentials', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  name: textPg('name').notNull(),
  description: textPg('description'),
  point_of_contact_email: textPg('point_of_contact_email').notNull(),
  /** Built-in key for automatically granted credentials; null for manually managed ones. */
  system_key: textPg('system_key'),
  /** When set, the credential is archived and hidden from normal listings. */
  archived_at: timestamp('archived_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  systemKeyUnique: uniqueIndexPg('volunteer_credentials_system_key_unique_pg').on(table.system_key),
  archivedAtIdx: indexPg('idx_volunteer_credentials_archived_at').on(table.archived_at),
}));

export const volunteerCredentialManagersPg = pgTable('volunteer_credential_managers', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  credential_id: integerPg('credential_id').notNull().references(() => volunteerCredentialsPg.id, {
    onDelete: 'cascade',
  }),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  credentialIdx: indexPg('idx_volunteer_credential_managers_credential_id').on(table.credential_id),
  memberIdx: indexPg('idx_volunteer_credential_managers_member_id').on(table.member_id),
  uniqueManager: uniqueIndexPg('volunteer_credential_managers_credential_member_unique_pg').on(
    table.credential_id,
    table.member_id
  ),
}));

export const volunteerRolesPg = pgTable('volunteer_roles', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  program_id: integerPg('program_id').notNull().references(() => volunteerProgramsPg.id, { onDelete: 'cascade' }),
  name: textPg('name').notNull(),
  description: textPg('description'),
  default_duration_minutes: integerPg('default_duration_minutes').default(180).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  programIdx: indexPg('idx_volunteer_roles_program_id').on(table.program_id),
}));

export const volunteerRoleCredentialsPg = pgTable('volunteer_role_credentials', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  role_id: integerPg('role_id').notNull().references(() => volunteerRolesPg.id, { onDelete: 'cascade' }),
  credential_id: integerPg('credential_id').notNull().references(() => volunteerCredentialsPg.id, {
    onDelete: 'cascade',
  }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  roleIdx: indexPg('idx_volunteer_role_credentials_role_id').on(table.role_id),
  credentialIdx: indexPg('idx_volunteer_role_credentials_credential_id').on(table.credential_id),
  uniqueRoleCredential: uniqueIndexPg('volunteer_role_credentials_role_credential_unique_pg').on(
    table.role_id,
    table.credential_id
  ),
}));

export const memberVolunteerCredentialsPg = pgTable('member_volunteer_credentials', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  credential_id: integerPg('credential_id').notNull().references(() => volunteerCredentialsPg.id, {
    onDelete: 'cascade',
  }),
  granted_by_member_id: integerPg('granted_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  granted_at: timestamp('granted_at', { withTimezone: false }).defaultNow().notNull(),
  expires_at: date('expires_at'), // YYYY-MM-DD, optional — grant is valid through this date
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdx: indexPg('idx_member_volunteer_credentials_member_id').on(table.member_id),
  credentialIdx: indexPg('idx_member_volunteer_credentials_credential_id').on(table.credential_id),
  uniqueMemberCredential: uniqueIndexPg('member_volunteer_credentials_member_credential_unique_pg').on(
    table.member_id,
    table.credential_id
  ),
}));

export const volunteerShiftsPg = pgTable('volunteer_shifts', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  program_id: integerPg('program_id').notNull().references(() => volunteerProgramsPg.id, { onDelete: 'cascade' }),
  start_dt: textPg('start_dt').notNull(),
  end_dt: textPg('end_dt').notNull(),
  /** Hours of volunteer credit granted for completing this shift. */
  credit_hours: doublePrecision('credit_hours').default(0).notNull(),
  recurrence_series_id: integerPg('recurrence_series_id'),
  recurrence_rule: textPg('recurrence_rule'),
  recurrence_date: textPg('recurrence_date'),
  /** When set, this shift is kept in sync with the attached free-form calendar event. */
  source_calendar_event_id: integerPg('source_calendar_event_id').references(() => calendarEventsPg.id, {
    onDelete: 'set null',
  }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  programIdx: indexPg('idx_volunteer_shifts_program_id').on(table.program_id),
  startDtIdx: indexPg('idx_volunteer_shifts_start_dt').on(table.start_dt),
  recurrenceSeriesIdx: indexPg('idx_volunteer_shifts_recurrence_series_id').on(table.recurrence_series_id),
  sourceCalendarEventIdx: indexPg('idx_volunteer_shifts_source_calendar_event_id').on(table.source_calendar_event_id),
}));

export const volunteerShiftExceptionsPg = pgTable('volunteer_shift_exceptions', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  recurrence_series_id: integerPg('recurrence_series_id').notNull(),
  exception_date: textPg('exception_date').notNull(),
}, (table) => ({
  seriesIdx: indexPg('idx_volunteer_shift_exceptions_series_id').on(table.recurrence_series_id),
  uniqueSeriesDate: uniqueIndexPg('volunteer_shift_exceptions_series_date_unique_pg').on(
    table.recurrence_series_id,
    table.exception_date
  ),
}));

export const volunteerShiftRolesPg = pgTable('volunteer_shift_roles', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  shift_id: integerPg('shift_id').notNull().references(() => volunteerShiftsPg.id, { onDelete: 'cascade' }),
  role_id: integerPg('role_id').notNull().references(() => volunteerRolesPg.id, { onDelete: 'cascade' }),
  volunteers_needed: integerPg('volunteers_needed').notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  shiftIdx: indexPg('idx_volunteer_shift_roles_shift_id').on(table.shift_id),
  roleIdx: indexPg('idx_volunteer_shift_roles_role_id').on(table.role_id),
  uniqueShiftRole: uniqueIndexPg('volunteer_shift_roles_shift_role_unique_pg').on(table.shift_id, table.role_id),
}));

export const volunteerSignupsPg = pgTable('volunteer_signups', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  shift_role_id: integerPg('shift_role_id').notNull().references(() => volunteerShiftRolesPg.id, {
    onDelete: 'cascade',
  }),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'cascade' }),
  guest_name: textPg('guest_name'),
  guest_email: textPg('guest_email'),
  access_token: textPg('access_token'),
  comments: textPg('comments'),
  signed_up_by_member_id: integerPg('signed_up_by_member_id').references(() => membersPg.id, {
    onDelete: 'set null',
  }),
  status: textPg('status').default('confirmed').notNull().$type<VolunteerSignupStatus>(),
  cancelled_at: timestamp('cancelled_at', { withTimezone: false }),
  reminder_sent_at: timestamp('reminder_sent_at', { withTimezone: false }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  shiftRoleIdx: indexPg('idx_volunteer_signups_shift_role_id').on(table.shift_role_id),
  memberIdx: indexPg('idx_volunteer_signups_member_id').on(table.member_id),
  statusIdx: indexPg('idx_volunteer_signups_status').on(table.status),
  accessTokenUnique: uniqueIndexPg('volunteer_signups_access_token_unique').on(table.access_token),
  uniqueShiftRoleMember: uniqueIndexPg('volunteer_signups_shift_role_member_unique_pg').on(
    table.shift_role_id,
    table.member_id
  ),
}));

export const volunteerHourLogsPg = pgTable('volunteer_hour_logs', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  member_id: integerPg('member_id').notNull().references(() => membersPg.id, { onDelete: 'cascade' }),
  volunteer_date: date('volunteer_date').notNull(),
  hours: doublePrecision('hours').notNull(),
  description: textPg('description').notNull(),
  created_by_member_id: integerPg('created_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  updated_by_member_id: integerPg('updated_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdx: indexPg('idx_volunteer_hour_logs_member_id').on(table.member_id),
  dateIdx: indexPg('idx_volunteer_hour_logs_volunteer_date').on(table.volunteer_date),
  createdAtIdx: indexPg('idx_volunteer_hour_logs_created_at').on(table.created_at),
}));

export const expenseReportsPg = pgTable('expense_reports', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  kind: textPg('kind').notNull().$type<ExpenseReportKind>(),
  status: textPg('status').default('pending_review').notNull().$type<ExpenseReportStatus>(),
  member_id: integerPg('member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  submitter_name: textPg('submitter_name').notNull(),
  submitter_email: textPg('submitter_email').notNull(),
  submitter_phone: textPg('submitter_phone'),
  mailing_address: textPg('mailing_address'),
  access_token: textPg('access_token'),
  committee_id: integerPg('committee_id').references(() => governanceCommitteesPg.id, { onDelete: 'set null' }),
  committee_name: textPg('committee_name'),
  committee_custom: textPg('committee_custom'),
  purpose: textPg('purpose'),
  requested_amount_minor: integerPg('requested_amount_minor').notNull(),
  requested_currency: textPg('requested_currency').default('usd').notNull(),
  amount_justification: textPg('amount_justification'),
  used_club_credit_card: integerPg('used_club_credit_card'),
  club_credit_card_owner_member_id: integerPg('club_credit_card_owner_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  club_credit_card_owner_name: textPg('club_credit_card_owner_name'),
  comments: textPg('comments'),
  activity_date: date('activity_date'),
  from_kind: textPg('from_kind').$type<ExpenseFromKind>(),
  from_other: textPg('from_other'),
  to_kind: textPg('to_kind').$type<ExpenseToKind>(),
  to_other: textPg('to_other'),
  round_trip_miles: doublePrecision('round_trip_miles'),
  trip_purpose: textPg('trip_purpose').$type<ExpenseTripPurpose>(),
  trip_purpose_other: textPg('trip_purpose_other'),
  status_changed_by_member_id: integerPg('status_changed_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  status_changed_by_name: textPg('status_changed_by_name'),
  status_changed_at: timestamp('status_changed_at', { withTimezone: false }),
  last_updated_by_member_id: integerPg('last_updated_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  last_updated_by_name: textPg('last_updated_by_name'),
  submitted_at: timestamp('submitted_at', { withTimezone: false }).defaultNow().notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  memberIdx: indexPg('idx_expense_reports_member_id').on(table.member_id),
  emailIdx: indexPg('idx_expense_reports_submitter_email').on(table.submitter_email),
  statusIdx: indexPg('idx_expense_reports_status').on(table.status),
  submittedIdx: indexPg('idx_expense_reports_submitted_at').on(table.submitted_at),
  accessTokenUnique: uniqueIndexPg('expense_reports_access_token_unique').on(table.access_token),
}));

export const expenseReportItemsPg = pgTable('expense_report_items', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  report_id: integerPg('report_id').notNull().references(() => expenseReportsPg.id, { onDelete: 'cascade' }),
  name: textPg('name').notNull(),
  expense_date: date('expense_date').notNull(),
  amount_minor: integerPg('amount_minor').notNull(),
  currency: textPg('currency').default('usd').notNull().$type<ExpenseReceiptCurrency>(),
  currency_other: textPg('currency_other'),
  includes_durable_good: integerPg('includes_durable_good').default(0).notNull(),
  no_receipt_explanation: textPg('no_receipt_explanation'),
  sort_order: integerPg('sort_order').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  reportIdx: indexPg('idx_expense_report_items_report_id').on(table.report_id),
}));

export const expenseDocumentsPg = pgTable('expense_documents', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  expense_item_id: integerPg('expense_item_id').notNull().references(() => expenseReportItemsPg.id, { onDelete: 'cascade' }),
  document_type: textPg('document_type').default('receipt').notNull().$type<ExpenseDocumentType>(),
  storage_key: textPg('storage_key').notNull(),
  original_filename: textPg('original_filename').notNull(),
  mime_type: textPg('mime_type').notNull(),
  byte_size: integerPg('byte_size').notNull(),
  sort_order: integerPg('sort_order').default(0).notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  expenseItemIdx: indexPg('idx_expense_documents_expense_item_id').on(table.expense_item_id),
  oneReceiptPerExpense: uniqueIndexPg('expense_documents_one_receipt_per_expense')
    .on(table.expense_item_id)
    .where(sql`${table.document_type} = 'receipt'`),
}));

export const expenseReportNotesPg = pgTable('expense_report_notes', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  report_id: integerPg('report_id').notNull().references(() => expenseReportsPg.id, { onDelete: 'cascade' }),
  author_member_id: integerPg('author_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  author_name: textPg('author_name').notNull(),
  body: textPg('body').notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  reportIdx: indexPg('idx_expense_report_notes_report_id').on(table.report_id),
}));

export const expenseReportChangesPg = pgTable('expense_report_changes', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  report_id: integerPg('report_id').notNull().references(() => expenseReportsPg.id, { onDelete: 'cascade' }),
  actor_member_id: integerPg('actor_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  actor_name: textPg('actor_name').notNull(),
  kind: textPg('kind').notNull().$type<ExpenseReportChangeKind>(),
  summary: textPg('summary').notNull(),
  details: textPg('details'),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  reportIdx: indexPg('idx_expense_report_changes_report_id').on(table.report_id),
}));

export const expenseReimbursementChecksPg = pgTable('expense_reimbursement_checks', {
  id: integerPg('id').primaryKey().generatedAlwaysAsIdentity(),
  payee_member_id: integerPg('payee_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  payee_name: textPg('payee_name').notNull(),
  payee_email: textPg('payee_email').notNull(),
  check_number: textPg('check_number').notNull(),
  amount_minor: integerPg('amount_minor').notNull(),
  currency: textPg('currency').default('usd').notNull(),
  issued_by_member_id: integerPg('issued_by_member_id').references(() => membersPg.id, { onDelete: 'set null' }),
  issued_by_name: textPg('issued_by_name').notNull(),
  issued_at: timestamp('issued_at', { withTimezone: false }).defaultNow().notNull(),
  created_at: timestamp('created_at', { withTimezone: false }).defaultNow().notNull(),
}, (table) => ({
  payeeMemberIdx: indexPg('idx_expense_reimbursement_checks_payee_member_id').on(table.payee_member_id),
  issuedAtIdx: indexPg('idx_expense_reimbursement_checks_issued_at').on(table.issued_at),
}));

export const expenseReimbursementCheckReportsPg = pgTable('expense_reimbursement_check_reports', {
  check_id: integerPg('check_id').notNull().references(() => expenseReimbursementChecksPg.id, { onDelete: 'cascade' }),
  report_id: integerPg('report_id').notNull().references(() => expenseReportsPg.id, { onDelete: 'cascade' }),
}, (table) => ({
  pk: primaryKeyPg({ columns: [table.check_id, table.report_id] }),
  reportUnique: uniqueIndexPg('expense_reimbursement_check_reports_report_unique').on(table.report_id),
  checkIdx: indexPg('idx_expense_reimbursement_check_reports_check_id').on(table.check_id),
}));

// Export schema objects for use in database initialization
export const sqliteSchema = {
  members: membersSqlite,
  authCodes: authCodesSqlite,
  authTokens: authTokensSqlite,
  personalAccessTokens: personalAccessTokensSqlite,
  webauthnCredentials: webauthnCredentialsSqlite,
  webauthnChallenges: webauthnChallengesSqlite,
  roles: rolesSqlite,
  roleScopeRules: roleScopeRulesSqlite,
  memberRoleAssignments: memberRoleAssignmentsSqlite,
  memberAccountAccessDelegations: memberAccountAccessDelegationsSqlite,
  curlingSeasons: curlingSeasonsSqlite,
  curlingSessions: curlingSessionsSqlite,
  leagues: leaguesSqlite,
  registrationStateTransitions: registrationStateTransitionsSqlite,
  curlingRegistrations: curlingRegistrationsSqlite,
  registrationSpecialLinks: registrationSpecialLinksSqlite,
  curlingLeagueSabbaticals: curlingLeagueSabbaticalsSqlite,
  registrationPolicyAcceptances: registrationPolicyAcceptancesSqlite,
  registrationSelections: registrationSelectionsSqlite,
  registrationLeaguePriorities: registrationLeaguePrioritiesSqlite,
  financialAssistanceRequests: financialAssistanceRequestsSqlite,
  registrationInvoices: registrationInvoicesSqlite,
  registrationInvoiceLineItems: registrationInvoiceLineItemsSqlite,
  registrationPaymentItemNames: registrationPaymentItemNamesSqlite,
  registrationPriceSettings: registrationPriceSettingsSqlite,
  registrationDiscountSettings: registrationDiscountSettingsSqlite,
  registrationEarlyAccessSettings: registrationEarlyAccessSettingsSqlite,
  registrationLeagueProcessingSettings: registrationLeagueProcessingSettingsSqlite,
  parentOrgConfirmationEmailState: parentOrgConfirmationEmailStateSqlite,
  rosterConfirmationEmailJobs: rosterConfirmationEmailJobsSqlite,
  registrationPaymentDeadlines: registrationPaymentDeadlinesSqlite,
  seasonMemberships: seasonMembershipsSqlite,
  curlingIcePrivileges: curlingIcePrivilegesSqlite,
  curlingSabbaticalSessions: curlingSabbaticalSessionsSqlite,
  leagueWaitlists: leagueWaitlistsSqlite,
  waitlistEntries: waitlistEntriesSqlite,
  waitlistOffers: waitlistOffersSqlite,
  waitlistAuditEvents: waitlistAuditEventsSqlite,
  registrationOutboundMessages: registrationOutboundMessagesSqlite,
  leagueDrawTimes: leagueDrawTimesSqlite,
  leagueExceptions: leagueExceptionsSqlite,
  sheets: sheetsSqlite,
  leagueExtraDraws: leagueExtraDrawsSqlite,
  drawSheetAvailability: drawSheetAvailabilitySqlite,
  leagueDivisions: leagueDivisionsSqlite,
  leagueTeams: leagueTeamsSqlite,
  games: gamesSqlite,
  leagueSettings: leagueSettingsSqlite,
  teamByeRequests: teamByeRequestsSqlite,
  gameResults: gameResultsSqlite,
  gameLineups: gameLineupsSqlite,
  teamMembers: teamMembersSqlite,
  leagueMemberRoles: leagueMemberRolesSqlite,
  leagueRoster: leagueRosterSqlite,
  memberAvailability: memberAvailabilitySqlite,
  spareRequests: spareRequestsSqlite,
  spareRequestInvitations: spareRequestInvitationsSqlite,
  spareRequestCcs: spareRequestCcsSqlite,
  spareResponses: spareResponsesSqlite,
  serverConfig: serverConfigSqlite,
  spareRequestNotificationQueue: spareRequestNotificationQueueSqlite,
  spareRequestNotificationDeliveries: spareRequestNotificationDeliveriesSqlite,
  feedback: feedbackSqlite,
  observabilityEvents: observabilityEventsSqlite,
  outboundEmails: outboundEmailsSqlite,
  paymentOrders: paymentOrdersSqlite,
  paymentTransactions: paymentTransactionsSqlite,
  paymentEvents: paymentEventsSqlite,
  refunds: refundsSqlite,
  webhooks: webhooksSqlite,
  webhookDeliveries: webhookDeliveriesSqlite,
  dailyActivity: dailyActivitySqlite,
  calendarEvents: calendarEventsSqlite,
  calendarEventLocations: calendarEventLocationsSqlite,
  calendarEventExceptions: calendarEventExceptionsSqlite,
  iceBookings: iceBookingsSqlite,
  articles: articlesSqlite,
  articleVersions: articleVersionsSqlite,
  permalinks: permalinksSqlite,
  permalinkHits: permalinkHitsSqlite,
  siteConfig: siteConfigSqlite,
  buildingAccessConfig: buildingAccessConfigSqlite,
  curlingStones: curlingStonesSqlite,
  curlingStonePlacements: curlingStonePlacementsSqlite,
  curlingStoneMaintenance: curlingStoneMaintenanceSqlite,
  publicContactRecipients: publicContactRecipientsSqlite,
  dashboardSections: dashboardSectionsSqlite,
  mailingLists: mailingListsSqlite,
  mauticMembershipSyncStatus: mauticMembershipSyncStatusSqlite,
  showcaseImages: showcaseImagesSqlite,
  menuItems: menuItemsSqlite,
  files: filesSqlite,
  sponsorshipLevels: sponsorshipLevelsSqlite,
  sponsors: sponsorsSqlite,
  sponsorships: sponsorshipsSqlite,
  governanceSettings: governanceSettingsSqlite,
  governanceBoardMembers: governanceBoardMembersSqlite,
  governanceCommittees: governanceCommitteesSqlite,
  governanceCommitteeChairs: governanceCommitteeChairsSqlite,
  governanceBoardMemberCommittees: governanceBoardMemberCommitteesSqlite,
  governanceOfficers: governanceOfficersSqlite,
  boardMeetingMinutes: boardMeetingMinutesSqlite,
  eventCategories: eventCategoriesSqlite,
  eventTransferGroups: eventTransferGroupsSqlite,
  events: eventsSqlite,
  eventTimespans: eventTimespansSqlite,
  eventLocations: eventLocationsSqlite,
  eventCategoryAssignments: eventCategoryAssignmentsSqlite,
  eventOwners: eventOwnersSqlite,
  eventRegistrationFields: eventRegistrationFieldsSqlite,
  eventRegistrations: eventRegistrationsSqlite,
  eventWaitlistOffers: eventWaitlistOffersSqlite,
  eventRegistrationMembers: eventRegistrationMembersSqlite,
  eventRegistrationFieldValues: eventRegistrationFieldValuesSqlite,
  eventSpecialLinks: eventSpecialLinksSqlite,
  eventCoordinatorTeams: eventCoordinatorTeamsSqlite,
  eventCoordinatorTeamSlots: eventCoordinatorTeamSlotsSqlite,
  volunteerPrograms: volunteerProgramsSqlite,
  volunteerProgramManagers: volunteerProgramManagersSqlite,
  donationCollections: donationCollectionsSqlite,
  donationCollectionManagers: donationCollectionManagersSqlite,
  volunteerCredentials: volunteerCredentialsSqlite,
  volunteerCredentialManagers: volunteerCredentialManagersSqlite,
  volunteerRoles: volunteerRolesSqlite,
  volunteerRoleCredentials: volunteerRoleCredentialsSqlite,
  memberVolunteerCredentials: memberVolunteerCredentialsSqlite,
  volunteerShifts: volunteerShiftsSqlite,
  volunteerShiftExceptions: volunteerShiftExceptionsSqlite,
  volunteerShiftRoles: volunteerShiftRolesSqlite,
  volunteerSignups: volunteerSignupsSqlite,
  volunteerHourLogs: volunteerHourLogsSqlite,
  expenseReports: expenseReportsSqlite,
  expenseReportItems: expenseReportItemsSqlite,
  expenseDocuments: expenseDocumentsSqlite,
  expenseReportNotes: expenseReportNotesSqlite,
  expenseReportChanges: expenseReportChangesSqlite,
  expenseReimbursementChecks: expenseReimbursementChecksSqlite,
  expenseReimbursementCheckReports: expenseReimbursementCheckReportsSqlite,
};

export const pgSchema = {
  members: membersPg,
  authCodes: authCodesPg,
  authTokens: authTokensPg,
  personalAccessTokens: personalAccessTokensPg,
  webauthnCredentials: webauthnCredentialsPg,
  webauthnChallenges: webauthnChallengesPg,
  roles: rolesPg,
  roleScopeRules: roleScopeRulesPg,
  memberRoleAssignments: memberRoleAssignmentsPg,
  memberAccountAccessDelegations: memberAccountAccessDelegationsPg,
  curlingSeasons: curlingSeasonsPg,
  curlingSessions: curlingSessionsPg,
  leagues: leaguesPg,
  registrationStateTransitions: registrationStateTransitionsPg,
  curlingRegistrations: curlingRegistrationsPg,
  registrationSpecialLinks: registrationSpecialLinksPg,
  curlingLeagueSabbaticals: curlingLeagueSabbaticalsPg,
  registrationPolicyAcceptances: registrationPolicyAcceptancesPg,
  registrationSelections: registrationSelectionsPg,
  registrationLeaguePriorities: registrationLeaguePrioritiesPg,
  financialAssistanceRequests: financialAssistanceRequestsPg,
  registrationInvoices: registrationInvoicesPg,
  registrationInvoiceLineItems: registrationInvoiceLineItemsPg,
  registrationPaymentItemNames: registrationPaymentItemNamesPg,
  registrationPriceSettings: registrationPriceSettingsPg,
  registrationDiscountSettings: registrationDiscountSettingsPg,
  registrationEarlyAccessSettings: registrationEarlyAccessSettingsPg,
  registrationLeagueProcessingSettings: registrationLeagueProcessingSettingsPg,
  parentOrgConfirmationEmailState: parentOrgConfirmationEmailStatePg,
  rosterConfirmationEmailJobs: rosterConfirmationEmailJobsPg,
  registrationPaymentDeadlines: registrationPaymentDeadlinesPg,
  seasonMemberships: seasonMembershipsPg,
  curlingIcePrivileges: curlingIcePrivilegesPg,
  curlingSabbaticalSessions: curlingSabbaticalSessionsPg,
  leagueWaitlists: leagueWaitlistsPg,
  waitlistEntries: waitlistEntriesPg,
  waitlistOffers: waitlistOffersPg,
  waitlistAuditEvents: waitlistAuditEventsPg,
  registrationOutboundMessages: registrationOutboundMessagesPg,
  leagueDrawTimes: leagueDrawTimesPg,
  leagueExceptions: leagueExceptionsPg,
  sheets: sheetsPg,
  leagueExtraDraws: leagueExtraDrawsPg,
  drawSheetAvailability: drawSheetAvailabilityPg,
  leagueDivisions: leagueDivisionsPg,
  leagueTeams: leagueTeamsPg,
  games: gamesPg,
  leagueSettings: leagueSettingsPg,
  teamByeRequests: teamByeRequestsPg,
  gameResults: gameResultsPg,
  gameLineups: gameLineupsPg,
  teamMembers: teamMembersPg,
  leagueMemberRoles: leagueMemberRolesPg,
  leagueRoster: leagueRosterPg,
  memberAvailability: memberAvailabilityPg,
  spareRequests: spareRequestsPg,
  spareRequestInvitations: spareRequestInvitationsPg,
  spareRequestCcs: spareRequestCcsPg,
  spareResponses: spareResponsesPg,
  serverConfig: serverConfigPg,
  spareRequestNotificationQueue: spareRequestNotificationQueuePg,
  spareRequestNotificationDeliveries: spareRequestNotificationDeliveriesPg,
  feedback: feedbackPg,
  observabilityEvents: observabilityEventsPg,
  outboundEmails: outboundEmailsPg,
  paymentOrders: paymentOrdersPg,
  paymentTransactions: paymentTransactionsPg,
  paymentEvents: paymentEventsPg,
  refunds: refundsPg,
  webhooks: webhooksPg,
  webhookDeliveries: webhookDeliveriesPg,
  dailyActivity: dailyActivityPg,
  calendarEvents: calendarEventsPg,
  calendarEventLocations: calendarEventLocationsPg,
  calendarEventExceptions: calendarEventExceptionsPg,
  iceBookings: iceBookingsPg,
  articles: articlesPg,
  articleVersions: articleVersionsPg,
  permalinks: permalinksPg,
  permalinkHits: permalinkHitsPg,
  siteConfig: siteConfigPg,
  buildingAccessConfig: buildingAccessConfigPg,
  curlingStones: curlingStonesPg,
  curlingStonePlacements: curlingStonePlacementsPg,
  curlingStoneMaintenance: curlingStoneMaintenancePg,
  publicContactRecipients: publicContactRecipientsPg,
  dashboardSections: dashboardSectionsPg,
  mailingLists: mailingListsPg,
  mauticMembershipSyncStatus: mauticMembershipSyncStatusPg,
  showcaseImages: showcaseImagesPg,
  menuItems: menuItemsPg,
  files: filesPg,
  sponsorshipLevels: sponsorshipLevelsPg,
  sponsors: sponsorsPg,
  sponsorships: sponsorshipsPg,
  governanceSettings: governanceSettingsPg,
  governanceBoardMembers: governanceBoardMembersPg,
  governanceCommittees: governanceCommitteesPg,
  governanceCommitteeChairs: governanceCommitteeChairsPg,
  governanceBoardMemberCommittees: governanceBoardMemberCommitteesPg,
  governanceOfficers: governanceOfficersPg,
  boardMeetingMinutes: boardMeetingMinutesPg,
  eventCategories: eventCategoriesPg,
  eventTransferGroups: eventTransferGroupsPg,
  events: eventsPg,
  eventTimespans: eventTimespansPg,
  eventLocations: eventLocationsPg,
  eventCategoryAssignments: eventCategoryAssignmentsPg,
  eventOwners: eventOwnersPg,
  eventRegistrationFields: eventRegistrationFieldsPg,
  eventRegistrations: eventRegistrationsPg,
  eventWaitlistOffers: eventWaitlistOffersPg,
  eventRegistrationMembers: eventRegistrationMembersPg,
  eventRegistrationFieldValues: eventRegistrationFieldValuesPg,
  eventSpecialLinks: eventSpecialLinksPg,
  eventCoordinatorTeams: eventCoordinatorTeamsPg,
  eventCoordinatorTeamSlots: eventCoordinatorTeamSlotsPg,
  volunteerPrograms: volunteerProgramsPg,
  volunteerProgramManagers: volunteerProgramManagersPg,
  donationCollections: donationCollectionsPg,
  donationCollectionManagers: donationCollectionManagersPg,
  volunteerCredentials: volunteerCredentialsPg,
  volunteerCredentialManagers: volunteerCredentialManagersPg,
  volunteerRoles: volunteerRolesPg,
  volunteerRoleCredentials: volunteerRoleCredentialsPg,
  memberVolunteerCredentials: memberVolunteerCredentialsPg,
  volunteerShifts: volunteerShiftsPg,
  volunteerShiftExceptions: volunteerShiftExceptionsPg,
  volunteerShiftRoles: volunteerShiftRolesPg,
  volunteerSignups: volunteerSignupsPg,
  volunteerHourLogs: volunteerHourLogsPg,
  expenseReports: expenseReportsPg,
  expenseReportItems: expenseReportItemsPg,
  expenseDocuments: expenseDocumentsPg,
  expenseReportNotes: expenseReportNotesPg,
  expenseReportChanges: expenseReportChangesPg,
  expenseReimbursementChecks: expenseReimbursementChecksPg,
  expenseReimbursementCheckReports: expenseReimbursementCheckReportsPg,
};
