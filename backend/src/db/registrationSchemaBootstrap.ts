import type { DatabaseAdapter } from './adapter.js';
import { sql } from 'drizzle-orm';
import { getDatabaseConfig } from './config.js';
import { getDrizzleDb } from './drizzle-db.js';
import { ensureLeagueWaitlistSchema } from './waitlistSchemaMigration.js';

/** Registration shell DDL. */
export const curlingRegistrationDDLBase = `
  CREATE TABLE IF NOT EXISTS curling_seasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    mautic_segment_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS mautic_membership_sync_status (
    id INTEGER PRIMARY KEY NOT NULL,
    last_run_at DATETIME,
    last_run_status TEXT,
    last_run_summary TEXT,
    last_run_triggered_by_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS curling_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    season_id INTEGER NOT NULL REFERENCES curling_seasons(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_curling_sessions_season_id ON curling_sessions(season_id);
  CREATE INDEX IF NOT EXISTS idx_curling_sessions_season_start ON curling_sessions(season_id, start_date);

  CREATE TABLE IF NOT EXISTS registration_state_transitions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    season_id INTEGER NOT NULL REFERENCES curling_seasons(id) ON DELETE CASCADE,
    session_id INTEGER NOT NULL REFERENCES curling_sessions(id) ON DELETE CASCADE,
    effective_at TIMESTAMP NOT NULL,
    state TEXT NOT NULL CHECK(state IN ('closed', 'priority', 'open')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_registration_state_transitions_season_id ON registration_state_transitions(season_id);
  CREATE INDEX IF NOT EXISTS idx_registration_state_transitions_session_id ON registration_state_transitions(session_id);
  CREATE INDEX IF NOT EXISTS idx_registration_state_transitions_lookup ON registration_state_transitions(season_id, session_id, effective_at);

  CREATE TABLE IF NOT EXISTS curling_registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    season_id INTEGER NOT NULL REFERENCES curling_seasons(id) ON DELETE RESTRICT,
    session_id INTEGER NOT NULL REFERENCES curling_sessions(id) ON DELETE RESTRICT,
    submitted_by_member_id INTEGER REFERENCES members(id) ON DELETE RESTRICT,
    curler_member_id INTEGER REFERENCES members(id) ON DELETE RESTRICT,
    returning_member_answer INTEGER CHECK(returning_member_answer IN (0, 1)),
    registering_for_self INTEGER CHECK(registering_for_self IN (0, 1)),
    demographics_current_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(demographics_current_confirmed IN (0, 1)),
    guardian_first_name TEXT,
    guardian_last_name TEXT,
    guardian_email TEXT,
    guardian_phone TEXT,
    membership_option TEXT NOT NULL DEFAULT 'none' CHECK(membership_option IN ('none', 'regular', 'social', 'regular_spare_only', 'junior_recreational')),
    ice_privileges_choice TEXT NOT NULL DEFAULT 'none' CHECK(ice_privileges_choice IN ('none', 'league_play', 'basic_ice')),
    experience_type TEXT CHECK(experience_type IN ('none_or_minimal', 'specified_years', 'known_existing')),
    experience_self_reported_years REAL,
    student_discount_claimed INTEGER NOT NULL DEFAULT 0 CHECK(student_discount_claimed IN (0, 1)),
    student_institution TEXT,
    reciprocal_discount_claimed INTEGER NOT NULL DEFAULT 0 CHECK(reciprocal_discount_claimed IN (0, 1)),
    reciprocal_club_name TEXT,
    last_fee_preview_json TEXT,
    payment_decision_json TEXT,
    status TEXT NOT NULL DEFAULT 'identity_incomplete' CHECK(status IN (
      'identity_incomplete',
      'policies_incomplete',
      'demographics_incomplete',
      'shell_complete',
      'submitted',
      'awaiting_staff_review',
      'awaiting_placement',
      'awaiting_payment',
      'payment_started',
      'paid',
      'confirmed',
      'cancelled'
    )),
    shell_completed_at DATETIME,
    submitted_at DATETIME,
    cancelled_at DATETIME,
    desired_league_count INTEGER,
    name_tag_replacement_quantity INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_curling_registrations_season_id ON curling_registrations(season_id);
  CREATE INDEX IF NOT EXISTS idx_curling_registrations_session_id ON curling_registrations(session_id);
  CREATE INDEX IF NOT EXISTS idx_curling_registrations_curler_member_id ON curling_registrations(curler_member_id);
  CREATE INDEX IF NOT EXISTS idx_curling_registrations_submitted_by_member_id ON curling_registrations(submitted_by_member_id);
  CREATE INDEX IF NOT EXISTS idx_curling_registrations_status ON curling_registrations(status);
  CREATE INDEX IF NOT EXISTS idx_curling_registrations_resume ON curling_registrations(season_id, session_id, curler_member_id, status);

  CREATE TABLE IF NOT EXISTS registration_policy_acceptances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL REFERENCES curling_registrations(id) ON DELETE CASCADE,
    policy_type TEXT NOT NULL CHECK(policy_type IN ('code_of_conduct', 'maapp', 'privacy')),
    policy_url TEXT NOT NULL,
    accepted_by_member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    accepted_for_member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    accepted_at DATETIME NOT NULL,
    policy_version TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(registration_id, policy_type)
  );
  CREATE INDEX IF NOT EXISTS idx_registration_policy_acceptances_registration_id ON registration_policy_acceptances(registration_id);

  CREATE TABLE IF NOT EXISTS registration_price_settings (
    scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
    regular_membership_fee_minor INTEGER NOT NULL DEFAULT 0,
    social_membership_fee_minor INTEGER NOT NULL DEFAULT 0,
    spare_only_ice_privilege_fee_minor INTEGER NOT NULL DEFAULT 0,
    sabbatical_fee_minor INTEGER NOT NULL DEFAULT 0,
    junior_recreational_fee_minor INTEGER NOT NULL DEFAULT 0,
    default_league_fee_minor INTEGER NOT NULL DEFAULT 0,
    replacement_name_tag_fee_minor INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS registration_discount_settings (
    scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
    student_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
    student_discount_amount_value INTEGER NOT NULL DEFAULT 0,
    reciprocal_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
    reciprocal_discount_amount_value INTEGER NOT NULL DEFAULT 0,
    winter_only_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
    winter_only_discount_amount_value INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`;

/** Registration subgraph DDL; must match `drizzle-schema` registration/league tables. */
export const curlingRegistrationExtendedDDL = `
  CREATE TABLE IF NOT EXISTS curling_league_sabbaticals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    partner_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    lineage_key TEXT,
    original_league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE RESTRICT,
    current_league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE RESTRICT,
    source_registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    first_sabbatical_league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE RESTRICT,
    first_sabbatical_start_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    staff_override INTEGER NOT NULL DEFAULT 0,
    staff_override_reason TEXT,
    released_at DATETIME,
    released_reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_curling_league_sabbaticals_member_id ON curling_league_sabbaticals(member_id);
  CREATE INDEX IF NOT EXISTS idx_curling_league_sabbaticals_current_league_id ON curling_league_sabbaticals(current_league_id);
  CREATE INDEX IF NOT EXISTS idx_curling_league_sabbaticals_status ON curling_league_sabbaticals(status);
  CREATE INDEX IF NOT EXISTS idx_curling_league_sabbaticals_first_start ON curling_league_sabbaticals(first_sabbatical_start_date);

  CREATE TABLE IF NOT EXISTS registration_selections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL REFERENCES curling_registrations(id) ON DELETE CASCADE,
    league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL,
    selection_type TEXT NOT NULL,
    rank INTEGER,
    replaces_league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL,
    related_sabbatical_id INTEGER REFERENCES curling_league_sabbaticals(id) ON DELETE SET NULL,
    is_temporary_sabbatical_fill INTEGER NOT NULL DEFAULT 0,
    byot_teammate_text TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    fee_amount_minor_snapshot INTEGER NOT NULL DEFAULT 0,
    discount_amount_minor_snapshot INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_registration_selections_registration_id ON registration_selections(registration_id);
  CREATE INDEX IF NOT EXISTS idx_registration_selections_league_id ON registration_selections(league_id);
  CREATE INDEX IF NOT EXISTS idx_registration_selections_selection_type ON registration_selections(selection_type);
  CREATE INDEX IF NOT EXISTS idx_registration_selections_status ON registration_selections(status);

  CREATE TABLE IF NOT EXISTS registration_league_priorities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL REFERENCES curling_registrations(id) ON DELETE CASCADE,
    league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    priority_rank INTEGER NOT NULL,
    byot_teammate_text TEXT,
    team_roster_placements TEXT,
    fee_amount_minor_snapshot INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_registration_league_priorities_registration_id ON registration_league_priorities(registration_id);
  CREATE INDEX IF NOT EXISTS idx_registration_league_priorities_league_id ON registration_league_priorities(league_id);
  CREATE UNIQUE INDEX IF NOT EXISTS registration_league_priorities_registration_league_unique ON registration_league_priorities(registration_id, league_id);
  CREATE UNIQUE INDEX IF NOT EXISTS registration_league_priorities_registration_rank_unique ON registration_league_priorities(registration_id, priority_rank);

  CREATE TABLE IF NOT EXISTS curling_sabbatical_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sabbatical_id INTEGER NOT NULL REFERENCES curling_league_sabbaticals(id) ON DELETE CASCADE,
    league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE RESTRICT,
    registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    fee_amount_minor INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'unpaid',
    starts_at DATETIME,
    ends_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_curling_sabbatical_sessions_sabbatical_id ON curling_sabbatical_sessions(sabbatical_id);

  CREATE TABLE IF NOT EXISTS financial_assistance_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL REFERENCES curling_registrations(id) ON DELETE CASCADE,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    requested_percentage REAL NOT NULL,
    approved_percentage REAL,
    status TEXT NOT NULL DEFAULT 'pending',
    reviewed_by_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    reviewed_at DATETIME,
    staff_notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_financial_assistance_requests_registration_id ON financial_assistance_requests(registration_id);

  CREATE TABLE IF NOT EXISTS registration_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL REFERENCES curling_registrations(id) ON DELETE CASCADE,
    payer_member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'draft',
    subtotal_minor INTEGER NOT NULL DEFAULT 0,
    discount_minor INTEGER NOT NULL DEFAULT 0,
    total_minor INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'usd',
    deferred INTEGER NOT NULL DEFAULT 0,
    deferred_reason TEXT,
    stripe_checkout_session_id TEXT,
    stripe_payment_intent_id TEXT,
    payment_order_id INTEGER,
    paid_at DATETIME,
    offline_payment_note TEXT,
    offline_recorded_by_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_registration_invoices_registration_id ON registration_invoices(registration_id);
  CREATE INDEX IF NOT EXISTS idx_registration_invoices_payer_member_id ON registration_invoices(payer_member_id);
  CREATE INDEX IF NOT EXISTS idx_registration_invoices_status ON registration_invoices(status);
  CREATE INDEX IF NOT EXISTS idx_registration_invoices_stripe_checkout_session_id ON registration_invoices(stripe_checkout_session_id);

  CREATE TABLE IF NOT EXISTS registration_invoice_line_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES registration_invoices(id) ON DELETE CASCADE,
    line_type TEXT NOT NULL,
    description TEXT NOT NULL,
    related_league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL,
    related_selection_id INTEGER REFERENCES registration_selections(id) ON DELETE SET NULL,
    amount_minor INTEGER NOT NULL,
    discount_eligible INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_registration_invoice_line_items_invoice_id ON registration_invoice_line_items(invoice_id);

  CREATE TABLE IF NOT EXISTS registration_payment_item_names (
    line_type TEXT PRIMARY KEY NOT NULL,
    payment_item_name TEXT
  );

  CREATE TABLE IF NOT EXISTS season_memberships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    season_id INTEGER NOT NULL REFERENCES curling_seasons(id) ON DELETE CASCADE,
    membership_type TEXT NOT NULL,
    starts_at DATETIME NOT NULL,
    ends_at DATETIME NOT NULL,
    source_registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    payment_order_id INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_season_memberships_member_id ON season_memberships(member_id);
  CREATE INDEX IF NOT EXISTS idx_season_memberships_season_id ON season_memberships(season_id);

  CREATE TABLE IF NOT EXISTS curling_ice_privileges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    season_id INTEGER NOT NULL REFERENCES curling_seasons(id) ON DELETE CASCADE,
    session_id INTEGER NOT NULL REFERENCES curling_sessions(id) ON DELETE CASCADE,
    source_type TEXT NOT NULL,
    source_registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    source_league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_curling_ice_privileges_member_id ON curling_ice_privileges(member_id);

  CREATE TABLE IF NOT EXISTS league_waitlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    frozen_entry_count INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_league_waitlists_status ON league_waitlists(status);

  CREATE TABLE IF NOT EXISTS waitlist_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    waitlist_id INTEGER NOT NULL REFERENCES league_waitlists(id) ON DELETE CASCADE,
    source_registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    team_roster_text TEXT,
    position_sort_key TEXT NOT NULL,
    joined_at DATETIME NOT NULL,
    decline_count INTEGER NOT NULL DEFAULT 0,
    priority_rank INTEGER,
    desired_league_count INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    rolled_over_from_waitlist_entry_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_waitlist_entries_waitlist_id ON waitlist_entries(waitlist_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_entries_member_id ON waitlist_entries(member_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_entries_status ON waitlist_entries(status);
  CREATE INDEX IF NOT EXISTS idx_waitlist_entries_position_sort_key ON waitlist_entries(position_sort_key);
  CREATE INDEX IF NOT EXISTS idx_waitlist_entries_joined_at ON waitlist_entries(joined_at);
  CREATE INDEX IF NOT EXISTS idx_waitlist_entries_source_registration_id ON waitlist_entries(source_registration_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_entries_active_member_waitlist ON waitlist_entries(member_id, waitlist_id) WHERE status = 'active';

  CREATE TABLE IF NOT EXISTS waitlist_offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    waitlist_entry_id INTEGER NOT NULL REFERENCES waitlist_entries(id) ON DELETE CASCADE,
    league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE RESTRICT,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
    offer_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    offered_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    responded_at DATETIME,
    response_source TEXT,
    response_token TEXT,
    offered_by_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    source_registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    payment_link_id TEXT,
    cancellation_reason TEXT,
    staff_notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_waitlist_offers_waitlist_entry_id ON waitlist_offers(waitlist_entry_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_offers_league_id ON waitlist_offers(league_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_offers_member_id ON waitlist_offers(member_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_offers_status ON waitlist_offers(status);
  CREATE INDEX IF NOT EXISTS idx_waitlist_offers_expires_at ON waitlist_offers(expires_at);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_offers_response_token ON waitlist_offers(response_token);

  CREATE TABLE IF NOT EXISTS waitlist_audit_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    waitlist_entry_id INTEGER REFERENCES waitlist_entries(id) ON DELETE SET NULL,
    league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL,
    member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    actor_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    source TEXT NOT NULL,
    action TEXT NOT NULL,
    reason TEXT,
    before_json TEXT,
    after_json TEXT,
    metadata_json TEXT,
    created_at DATETIME NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_waitlist_audit_events_waitlist_entry_id ON waitlist_audit_events(waitlist_entry_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_audit_events_league_id ON waitlist_audit_events(league_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_audit_events_member_id ON waitlist_audit_events(member_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_audit_events_actor_member_id ON waitlist_audit_events(actor_member_id);
  CREATE INDEX IF NOT EXISTS idx_waitlist_audit_events_created_at ON waitlist_audit_events(created_at);
  CREATE INDEX IF NOT EXISTS idx_waitlist_audit_events_action ON waitlist_audit_events(action);

  CREATE TABLE IF NOT EXISTS registration_outbound_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_type TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    recipient_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    waitlist_offer_id INTEGER REFERENCES waitlist_offers(id) ON DELETE SET NULL,
    waitlist_entry_id INTEGER REFERENCES waitlist_entries(id) ON DELETE SET NULL,
    resend_of_message_id INTEGER,
    subject TEXT NOT NULL,
    html_body TEXT NOT NULL,
    text_body TEXT NOT NULL,
    payload_json TEXT,
    delivery_status TEXT NOT NULL DEFAULT 'pending',
    provider_message_id TEXT,
    error_detail TEXT,
    sent_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_registration_outbound_messages_registration_created ON registration_outbound_messages(registration_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_registration_outbound_messages_waitlist_offer ON registration_outbound_messages(waitlist_offer_id);
  CREATE INDEX IF NOT EXISTS idx_registration_outbound_messages_waitlist_entry ON registration_outbound_messages(waitlist_entry_id);
  CREATE INDEX IF NOT EXISTS idx_registration_outbound_messages_recipient_member ON registration_outbound_messages(recipient_member_id);
  CREATE INDEX IF NOT EXISTS idx_registration_outbound_messages_delivery_status ON registration_outbound_messages(delivery_status);
  CREATE INDEX IF NOT EXISTS idx_registration_outbound_messages_type ON registration_outbound_messages(message_type);
`;

const memberExperienceBaselineColumnsSQLite: { name: string; ddl: string }[] = [
  { name: 'baseline_other_club_experience_years', ddl: 'baseline_other_club_experience_years REAL NOT NULL DEFAULT 0' },
  { name: 'baseline_club_experience_years', ddl: 'baseline_club_experience_years REAL NOT NULL DEFAULT 0' },
];

const memberDemographicColumnsSQLite: { name: string; ddl: string }[] = [
  { name: 'first_name', ddl: 'first_name TEXT' },
  { name: 'last_name', ddl: 'last_name TEXT' },
  { name: 'date_of_birth', ddl: 'date_of_birth DATE' },
  { name: 'mailing_address', ddl: 'mailing_address TEXT' },
  { name: 'emergency_contact_name', ddl: 'emergency_contact_name TEXT' },
  { name: 'emergency_contact_phone', ddl: 'emergency_contact_phone TEXT' },
  { name: 'preferred_pronouns', ddl: 'preferred_pronouns TEXT' },
  { name: 'usa_curling_competition_gender', ddl: "usa_curling_competition_gender TEXT DEFAULT 'Unspecified'" },
  { name: 'name_tag_name', ddl: 'name_tag_name TEXT' },
  { name: 'name_tag_include_pronouns', ddl: 'name_tag_include_pronouns INTEGER' },
  { name: 'guardian_first_name', ddl: 'guardian_first_name TEXT' },
  { name: 'guardian_last_name', ddl: 'guardian_last_name TEXT' },
  { name: 'guardian_email', ddl: 'guardian_email TEXT' },
  { name: 'guardian_phone', ddl: 'guardian_phone TEXT' },
];

const memberParentOrgColumnsSQLite: { name: string; ddl: string; pgType: string }[] = [
  {
    name: 'usa_curling_membership_opt_in',
    ddl: 'usa_curling_membership_opt_in INTEGER CHECK(usa_curling_membership_opt_in IN (0, 1))',
    pgType: 'INTEGER',
  },
  {
    name: 'uswca_membership_opt_in',
    ddl: 'uswca_membership_opt_in INTEGER CHECK(uswca_membership_opt_in IN (0, 1))',
    pgType: 'INTEGER',
  },
  {
    name: 'usa_curling_membership_number',
    ddl: 'usa_curling_membership_number TEXT',
    pgType: 'TEXT',
  },
];

function curlingRegistrationDDLForDialect(isPostgres: boolean): string {
  const merged = curlingRegistrationDDLBase + curlingRegistrationExtendedDDL;
  if (!isPostgres) return merged;
  let s = merged;
  s = s.replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g, 'SERIAL PRIMARY KEY');
  s = s.replace(/DATETIME DEFAULT CURRENT_TIMESTAMP/g, 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP');
  s = s.replace(/DATETIME NOT NULL\b/g, 'TIMESTAMP NOT NULL');
  s = s.replace(/\bDATETIME\b/g, 'TIMESTAMP');
  return s;
}

/** Play-in entry tables (TLINE points ledger + declared entry teams) for play-in based leagues. */
const leagueEntryDDL = `
  CREATE TABLE IF NOT EXISTS league_entry_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    points_half INTEGER NOT NULL DEFAULT 0,
    counts_as_returning INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'manual',
    notes TEXT,
    created_by_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_league_entry_points_league_id ON league_entry_points(league_id);
  CREATE INDEX IF NOT EXISTS idx_league_entry_points_member_id ON league_entry_points(member_id);
  CREATE INDEX IF NOT EXISTS idx_league_entry_points_league_member ON league_entry_points(league_id, member_id);

  CREATE TABLE IF NOT EXISTS league_entry_teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    name TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_from_registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_league_entry_teams_league_id ON league_entry_teams(league_id);
  CREATE INDEX IF NOT EXISTS idx_league_entry_teams_status ON league_entry_teams(status);

  CREATE TABLE IF NOT EXISTS league_entry_team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_team_id INTEGER NOT NULL REFERENCES league_entry_teams(id) ON DELETE CASCADE,
    member_id INTEGER REFERENCES members(id) ON DELETE CASCADE,
    pending_name TEXT,
    source_registration_id INTEGER REFERENCES curling_registrations(id) ON DELETE SET NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_league_entry_team_members_entry_team_id ON league_entry_team_members(entry_team_id);
  CREATE INDEX IF NOT EXISTS idx_league_entry_team_members_member_id ON league_entry_team_members(member_id);
  CREATE UNIQUE INDEX IF NOT EXISTS league_entry_team_members_team_member_unique ON league_entry_team_members(entry_team_id, member_id);
`;

function leagueEntryDDLForDialect(isPostgres: boolean): string {
  if (!isPostgres) return leagueEntryDDL;
  let s = leagueEntryDDL;
  s = s.replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g, 'SERIAL PRIMARY KEY');
  s = s.replace(/DATETIME DEFAULT CURRENT_TIMESTAMP/g, 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP');
  return s;
}

/** Idempotent DDL for installs that predate registration pricing tables (Postgres / SQLite). */
export async function ensureRegistrationPriceDiscountSettingsTablesExist(): Promise<void> {
  const config = getDatabaseConfig();
  if (!config || (config.type !== 'postgres' && config.type !== 'sqlite')) return;

  const { db } = getDrizzleDb();

  if (config.type === 'postgres') {
    await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_price_settings (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  regular_membership_fee_minor INTEGER NOT NULL DEFAULT 0,
  social_membership_fee_minor INTEGER NOT NULL DEFAULT 0,
  spare_only_ice_privilege_fee_minor INTEGER NOT NULL DEFAULT 0,
  sabbatical_fee_minor INTEGER NOT NULL DEFAULT 0,
  junior_recreational_fee_minor INTEGER NOT NULL DEFAULT 0,
  default_league_fee_minor INTEGER NOT NULL DEFAULT 0,
  replacement_name_tag_fee_minor INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`));
    try {
      await db.execute(sql.raw(`ALTER TABLE registration_price_settings ADD COLUMN IF NOT EXISTS default_league_fee_minor INTEGER NOT NULL DEFAULT 0`));
    } catch {
      /* ignore */
    }
    try {
      await db.execute(sql.raw(`ALTER TABLE registration_price_settings ADD COLUMN IF NOT EXISTS replacement_name_tag_fee_minor INTEGER NOT NULL DEFAULT 0`));
    } catch {
      /* ignore */
    }
    await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_discount_settings (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  student_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
  student_discount_amount_value INTEGER NOT NULL DEFAULT 0,
  reciprocal_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
  reciprocal_discount_amount_value INTEGER NOT NULL DEFAULT 0,
  winter_only_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
  winter_only_discount_amount_value INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`));
    await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_early_access_settings (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  enabled INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`));
    await db.execute(sql.raw(`
INSERT INTO registration_early_access_settings (scope, enabled, password_hash)
VALUES ('singleton', 0, NULL)
ON CONFLICT (scope) DO NOTHING`));
    await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_league_processing_settings (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  enabled INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`));
    await db.execute(sql.raw(`
INSERT INTO registration_league_processing_settings (scope, enabled)
VALUES ('singleton', 0)
ON CONFLICT (scope) DO NOTHING`));
    await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS parent_org_confirmation_email_state (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  last_queued_at TIMESTAMP,
  last_queued_count INTEGER NOT NULL DEFAULT 0,
  last_skipped_no_email INTEGER NOT NULL DEFAULT 0,
  last_confirm_by_date TEXT,
  last_actor_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`));
    await db.execute(sql.raw(`
INSERT INTO parent_org_confirmation_email_state (scope)
VALUES ('singleton')
ON CONFLICT (scope) DO NOTHING`));
    await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_payment_deadlines (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  season_id INTEGER NOT NULL REFERENCES curling_seasons(id) ON DELETE CASCADE,
  session_id INTEGER NOT NULL REFERENCES curling_sessions(id) ON DELETE CASCADE,
  payment_deadline_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`));
    await db.execute(sql.raw(`
CREATE UNIQUE INDEX IF NOT EXISTS registration_payment_deadlines_season_session_unique
  ON registration_payment_deadlines (season_id, session_id)`));
    await db.execute(sql.raw(`
CREATE INDEX IF NOT EXISTS idx_registration_payment_deadlines_season_id
  ON registration_payment_deadlines (season_id)`));
    await db.execute(sql.raw(`
CREATE INDEX IF NOT EXISTS idx_registration_payment_deadlines_session_id
  ON registration_payment_deadlines (session_id)`));
    return;
  }

  await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_price_settings (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  regular_membership_fee_minor INTEGER NOT NULL DEFAULT 0,
  social_membership_fee_minor INTEGER NOT NULL DEFAULT 0,
  spare_only_ice_privilege_fee_minor INTEGER NOT NULL DEFAULT 0,
  sabbatical_fee_minor INTEGER NOT NULL DEFAULT 0,
  junior_recreational_fee_minor INTEGER NOT NULL DEFAULT 0,
  default_league_fee_minor INTEGER NOT NULL DEFAULT 0,
  replacement_name_tag_fee_minor INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`));
  try {
    await db.execute(sql.raw(`ALTER TABLE registration_price_settings ADD COLUMN default_league_fee_minor INTEGER NOT NULL DEFAULT 0`));
  } catch {
    /* ignore duplicate column */
  }
  try {
    await db.execute(sql.raw(`ALTER TABLE registration_price_settings ADD COLUMN replacement_name_tag_fee_minor INTEGER NOT NULL DEFAULT 0`));
  } catch {
    /* ignore duplicate column */
  }
  await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_discount_settings (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  student_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
  student_discount_amount_value INTEGER NOT NULL DEFAULT 0,
  reciprocal_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
  reciprocal_discount_amount_value INTEGER NOT NULL DEFAULT 0,
  winter_only_discount_amount_type TEXT NOT NULL DEFAULT 'dollar',
  winter_only_discount_amount_value INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`));
  await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_early_access_settings (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  enabled INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`));
  await db.execute(sql.raw(`
INSERT OR IGNORE INTO registration_early_access_settings (scope, enabled, password_hash)
VALUES ('singleton', 0, NULL)`));
  await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_league_processing_settings (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  enabled INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`));
  await db.execute(sql.raw(`
INSERT OR IGNORE INTO registration_league_processing_settings (scope, enabled)
VALUES ('singleton', 0)`));
  await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS parent_org_confirmation_email_state (
  scope TEXT PRIMARY KEY NOT NULL DEFAULT 'singleton',
  last_queued_at DATETIME,
  last_queued_count INTEGER NOT NULL DEFAULT 0,
  last_skipped_no_email INTEGER NOT NULL DEFAULT 0,
  last_confirm_by_date TEXT,
  last_actor_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`));
  await db.execute(sql.raw(`
INSERT OR IGNORE INTO parent_org_confirmation_email_state (scope)
VALUES ('singleton')`));
  await db.execute(sql.raw(`
CREATE TABLE IF NOT EXISTS registration_payment_deadlines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  season_id INTEGER NOT NULL REFERENCES curling_seasons(id) ON DELETE CASCADE,
  session_id INTEGER NOT NULL REFERENCES curling_sessions(id) ON DELETE CASCADE,
  payment_deadline_at TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`));
  await db.execute(sql.raw(`
CREATE UNIQUE INDEX IF NOT EXISTS registration_payment_deadlines_season_session_unique
  ON registration_payment_deadlines (season_id, session_id)`));
  await db.execute(sql.raw(`
CREATE INDEX IF NOT EXISTS idx_registration_payment_deadlines_season_id
  ON registration_payment_deadlines (season_id)`));
  await db.execute(sql.raw(`
CREATE INDEX IF NOT EXISTS idx_registration_payment_deadlines_session_id
  ON registration_payment_deadlines (session_id)`));
}

async function allMaybe<T>(result: T[] | Promise<T[]>): Promise<T[]> {
  return result instanceof Promise ? await result : result;
}

async function ensureMemberExperienceBaselineColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  if (db.isAsync()) {
    await execSQL(
      db,
      'ALTER TABLE members ADD COLUMN IF NOT EXISTS baseline_other_club_experience_years DOUBLE PRECISION NOT NULL DEFAULT 0'
    );
    await execSQL(
      db,
      'ALTER TABLE members ADD COLUMN IF NOT EXISTS baseline_club_experience_years DOUBLE PRECISION NOT NULL DEFAULT 0'
    );
    return;
  }

  const stmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(members)`);
  const rows = await allMaybe(stmt.all());
  const names = new Set(rows.map((c) => String(c.name)));
  for (const col of memberExperienceBaselineColumnsSQLite) {
    if (!names.has(col.name)) {
      await execSQL(db, `ALTER TABLE members ADD COLUMN ${col.ddl}`);
    }
  }
}

function ensureMemberExperienceBaselineColumnsSync(
  db: DatabaseAdapter,
  execSQLSync: (d: DatabaseAdapter, s: string) => void
): void {
  const stmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(members)`);
  const rows = stmt.all() as { name?: string | null }[];
  const names = new Set(rows.map((c) => String(c.name)));
  for (const col of memberExperienceBaselineColumnsSQLite) {
    if (!names.has(col.name)) {
      execSQLSync(db, `ALTER TABLE members ADD COLUMN ${col.ddl}`);
    }
  }
}

async function ensureMemberParentOrgColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  if (db.isAsync()) {
    for (const col of memberParentOrgColumnsSQLite) {
      await execSQL(db, `ALTER TABLE members ADD COLUMN IF NOT EXISTS ${col.name} ${col.pgType}`);
    }
    return;
  }

  const stmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(members)`);
  const rows = await allMaybe(stmt.all());
  const names = new Set(rows.map((c) => String(c.name)));
  for (const col of memberParentOrgColumnsSQLite) {
    if (!names.has(col.name)) {
      await execSQL(db, `ALTER TABLE members ADD COLUMN ${col.ddl}`);
    }
  }
}

function ensureMemberParentOrgColumnsSync(
  db: DatabaseAdapter,
  execSQLSync: (d: DatabaseAdapter, s: string) => void
): void {
  const stmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(members)`);
  const rows = stmt.all() as { name?: string | null }[];
  const names = new Set(rows.map((c) => String(c.name)));
  for (const col of memberParentOrgColumnsSQLite) {
    if (!names.has(col.name)) {
      execSQLSync(db, `ALTER TABLE members ADD COLUMN ${col.ddl}`);
    }
  }
}

async function ensureMemberDemographicColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  await ensureMemberExperienceBaselineColumns(db, execSQL);
  await ensureMemberParentOrgColumns(db, execSQL);
  if (db.isAsync()) {
    for (const col of memberDemographicColumnsSQLite) {
      const pgType = col.name === 'date_of_birth' ? 'DATE' : 'TEXT';
      await execSQL(db, `ALTER TABLE members ADD COLUMN IF NOT EXISTS ${col.name} ${pgType}`);
    }
    return;
  }

  const stmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(members)`);
  const rows = await allMaybe(stmt.all());
  const names = new Set(rows.map((c) => String(c.name)));
  for (const col of memberDemographicColumnsSQLite) {
    if (!names.has(col.name)) {
      await execSQL(db, `ALTER TABLE members ADD COLUMN ${col.ddl}`);
    }
  }
}

function ensureMemberDemographicColumnsSync(
  db: DatabaseAdapter,
  execSQLSync: (d: DatabaseAdapter, s: string) => void
): void {
  ensureMemberExperienceBaselineColumnsSync(db, execSQLSync);
  ensureMemberParentOrgColumnsSync(db, execSQLSync);
  const stmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(members)`);
  const rows = stmt.all() as { name?: string | null }[];
  const names = new Set(rows.map((c) => String(c.name)));
  for (const col of memberDemographicColumnsSQLite) {
    if (!names.has(col.name)) {
      execSQLSync(db, `ALTER TABLE members ADD COLUMN ${col.ddl}`);
    }
  }
}

const leagueBootstrapColumnsSQLite: { name: string; ddl: string }[] = [
  { name: 'session_id', ddl: 'session_id INTEGER REFERENCES curling_sessions(id) ON DELETE SET NULL' },
  { name: 'league_type', ddl: "league_type TEXT NOT NULL DEFAULT 'standard' CHECK(league_type IN ('standard','bring_your_own_team'))" },
  { name: 'capacity_type', ddl: "capacity_type TEXT NOT NULL DEFAULT 'individual' CHECK(capacity_type IN ('individual','team'))" },
  { name: 'capacity_value', ddl: 'capacity_value INTEGER NOT NULL DEFAULT 0 CHECK(capacity_value >= 0)' },
  { name: 'registration_fee_minor', ddl: 'registration_fee_minor INTEGER NOT NULL DEFAULT 0 CHECK(registration_fee_minor >= 0)' },
  { name: 'registration_fee_override_minor', ddl: 'registration_fee_override_minor INTEGER CHECK(registration_fee_override_minor IS NULL OR registration_fee_override_minor >= 0)' },
  { name: 'requires_club_membership', ddl: 'requires_club_membership INTEGER NOT NULL DEFAULT 1' },
  { name: 'min_experience_years', ddl: 'min_experience_years REAL' },
  { name: 'max_experience_years', ddl: 'max_experience_years REAL' },
  { name: 'min_age', ddl: 'min_age INTEGER' },
  { name: 'max_age', ddl: 'max_age INTEGER' },
  { name: 'first_day_of_play', ddl: 'first_day_of_play DATE' },
  { name: 'last_day_of_play', ddl: 'last_day_of_play DATE' },
  { name: 'allows_waitlist', ddl: 'allows_waitlist INTEGER NOT NULL DEFAULT 1' },
  { name: 'waitlist_id', ddl: 'waitlist_id INTEGER REFERENCES league_waitlists(id) ON DELETE SET NULL' },
  { name: 'is_play_in_based', ddl: 'is_play_in_based INTEGER NOT NULL DEFAULT 0' },
  { name: 'is_junior_recreational', ddl: 'is_junior_recreational INTEGER NOT NULL DEFAULT 0' },
  { name: 'exempt_from_return_quota', ddl: 'exempt_from_return_quota INTEGER NOT NULL DEFAULT 0' },
  { name: 'play_in_spot_count', ddl: 'play_in_spot_count INTEGER NOT NULL DEFAULT 2' },
  { name: 'allows_sabbatical', ddl: 'allows_sabbatical INTEGER NOT NULL DEFAULT 1' },
  { name: 'allows_drop_ins', ddl: 'allows_drop_ins INTEGER NOT NULL DEFAULT 0' },
  { name: 'drop_in_fee_minor', ddl: 'drop_in_fee_minor INTEGER CHECK(drop_in_fee_minor IS NULL OR drop_in_fee_minor >= 0)' },
  { name: 'predecessor_league_id', ddl: 'predecessor_league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL' },
  { name: 'successor_league_id', ddl: 'successor_league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL' },
  { name: 'public_notes', ddl: 'public_notes TEXT' },
  { name: 'additional_rules_url', ddl: 'additional_rules_url TEXT' },
  {
    name: 'team_formation',
    ddl: "team_formation TEXT NOT NULL DEFAULT 'coordinator' CHECK(team_formation IN ('coordinator','skips_draft'))",
  },
  {
    name: 'draw_duration_minutes',
    ddl: 'draw_duration_minutes INTEGER NOT NULL DEFAULT 120',
  },
];

const registrationMembershipPaymentColumnsSQLite: { name: string; ddl: string }[] = [
  { name: 'membership_option', ddl: "membership_option TEXT NOT NULL DEFAULT 'none' CHECK(membership_option IN ('none', 'regular', 'social', 'regular_spare_only', 'junior_recreational'))" },
  { name: 'ice_privileges_choice', ddl: "ice_privileges_choice TEXT NOT NULL DEFAULT 'none' CHECK(ice_privileges_choice IN ('none', 'league_play', 'basic_ice'))" },
  { name: 'experience_type', ddl: "experience_type TEXT CHECK(experience_type IN ('none_or_minimal', 'specified_years', 'known_existing'))" },
  { name: 'experience_self_reported_years', ddl: 'experience_self_reported_years REAL' },
  { name: 'student_discount_claimed', ddl: 'student_discount_claimed INTEGER NOT NULL DEFAULT 0 CHECK(student_discount_claimed IN (0, 1))' },
  { name: 'student_institution', ddl: 'student_institution TEXT' },
  { name: 'reciprocal_discount_claimed', ddl: 'reciprocal_discount_claimed INTEGER NOT NULL DEFAULT 0 CHECK(reciprocal_discount_claimed IN (0, 1))' },
  { name: 'reciprocal_club_name', ddl: 'reciprocal_club_name TEXT' },
  { name: 'last_fee_preview_json', ddl: 'last_fee_preview_json TEXT' },
  { name: 'payment_decision_json', ddl: 'payment_decision_json TEXT' },
  { name: 'submitted_at', ddl: 'submitted_at DATETIME' },
  { name: 'desired_league_count', ddl: 'desired_league_count INTEGER' },
  { name: 'basic_ice_fallback_interest', ddl: 'basic_ice_fallback_interest INTEGER CHECK(basic_ice_fallback_interest IN (0, 1))' },
  { name: 'tuesday_backup_waitlist_id', ddl: 'tuesday_backup_waitlist_id INTEGER REFERENCES league_waitlists(id) ON DELETE SET NULL' },
  { name: 'membership_committee_comments', ddl: 'membership_committee_comments TEXT' },
  { name: 'name_tag_replacement_quantity', ddl: 'name_tag_replacement_quantity INTEGER' },
  { name: 'usa_curling_membership_opt_in', ddl: 'usa_curling_membership_opt_in INTEGER CHECK(usa_curling_membership_opt_in IN (0, 1))' },
  { name: 'uswca_membership_opt_in', ddl: 'uswca_membership_opt_in INTEGER CHECK(uswca_membership_opt_in IN (0, 1))' },
];

const waitlistOfferColumnsSQLite: { name: string; ddl: string }[] = [
  { name: 'response_token', ddl: 'response_token TEXT' },
  { name: 'cancellation_reason', ddl: 'cancellation_reason TEXT' },
  { name: 'staff_notes', ddl: 'staff_notes TEXT' },
];

const registrationInvoiceColumnsSQLite: { name: string; ddl: string }[] = [
  { name: 'offline_payment_note', ddl: 'offline_payment_note TEXT' },
  {
    name: 'offline_recorded_by_member_id',
    ddl: 'offline_recorded_by_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL',
  },
];

const registrationSelectionColumnsSQLite: { name: string; ddl: string }[] = [
  { name: 'team_roster_placements', ddl: 'team_roster_placements TEXT' },
];

const waitlistEntryColumnsSQLite: { name: string; ddl: string }[] = [
  { name: 'team_roster_text', ddl: 'team_roster_text TEXT' },
  { name: 'team_roster_placements', ddl: 'team_roster_placements TEXT' },
  { name: 'waitlist_id', ddl: 'waitlist_id INTEGER REFERENCES league_waitlists(id) ON DELETE CASCADE' },
  { name: 'priority_rank', ddl: 'priority_rank INTEGER' },
  { name: 'desired_league_count', ddl: 'desired_league_count INTEGER' },
];

async function ensureSQLiteColumn(
  db: DatabaseAdapter,
  table: string,
  columnName: string,
  alterFragment: string,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  const stmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(${table})`);
  const rows = await allMaybe(stmt.all());
  const names = new Set(rows.map((c) => String(c.name)));
  if (!names.has(columnName)) {
    await execSQL(db, `ALTER TABLE ${table} ADD COLUMN ${alterFragment}`);
  }
}

async function seedLeagueFeeOverridesIfNeeded(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  await execSQL(
    db,
    `UPDATE leagues SET registration_fee_override_minor = registration_fee_minor WHERE registration_fee_override_minor IS NULL AND (SELECT COUNT(*) FROM leagues WHERE registration_fee_override_minor IS NULL) = (SELECT COUNT(*) FROM leagues) AND (SELECT COUNT(*) FROM leagues) > 0`
  );
}

function seedLeagueFeeOverridesIfNeededSync(db: DatabaseAdapter, execSQLSync: (d: DatabaseAdapter, s: string) => void): void {
  execSQLSync(
    db,
    `UPDATE leagues SET registration_fee_override_minor = registration_fee_minor WHERE registration_fee_override_minor IS NULL AND (SELECT COUNT(*) FROM leagues WHERE registration_fee_override_minor IS NULL) = (SELECT COUNT(*) FROM leagues) AND (SELECT COUNT(*) FROM leagues) > 0`
  );
}

async function sqliteEnsureLeaguesRegistrationColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  for (const col of leagueBootstrapColumnsSQLite) {
    await ensureSQLiteColumn(db, 'leagues', col.name, col.ddl, execSQL);
  }
  await execSQL(
    db,
    `UPDATE leagues SET draw_duration_minutes = 90 WHERE format = 'doubles' AND draw_duration_minutes = 120`
  );
  await seedLeagueFeeOverridesIfNeeded(db, execSQL);
  await execSQL(
    db,
    `
    CREATE INDEX IF NOT EXISTS idx_leagues_session_id ON leagues(session_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_predecessor_league_id ON leagues(predecessor_league_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_successor_league_id ON leagues(successor_league_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_league_type ON leagues(league_type);
    CREATE INDEX IF NOT EXISTS idx_leagues_waitlist_id ON leagues(waitlist_id);
    `
  );
}

async function sqliteEnsureRegistrationMembershipPaymentColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  for (const col of registrationMembershipPaymentColumnsSQLite) {
    await ensureSQLiteColumn(db, 'curling_registrations', col.name, col.ddl, execSQL);
  }
}

async function sqliteEnsureRegistrationInvoiceColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  for (const col of registrationInvoiceColumnsSQLite) {
    await ensureSQLiteColumn(db, 'registration_invoices', col.name, col.ddl, execSQL);
  }
}

async function sqliteEnsureWaitlistOfferColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  for (const col of waitlistOfferColumnsSQLite) {
    await ensureSQLiteColumn(db, 'waitlist_offers', col.name, col.ddl, execSQL);
  }
  await execSQL(db, `CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_offers_response_token ON waitlist_offers(response_token)`);
}

async function sqliteEnsureRegistrationSelectionColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  for (const col of registrationSelectionColumnsSQLite) {
    await ensureSQLiteColumn(db, 'registration_selections', col.name, col.ddl, execSQL);
  }
}

async function sqliteEnsureWaitlistEntryColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  for (const col of waitlistEntryColumnsSQLite) {
    await ensureSQLiteColumn(db, 'waitlist_entries', col.name, col.ddl, execSQL);
  }
  await execSQL(db, 'CREATE INDEX IF NOT EXISTS idx_waitlist_entries_priority_rank ON waitlist_entries(priority_rank)');
}

async function sqliteEnsureLeagueSabbaticalColumns(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  await ensureSQLiteColumn(
    db,
    'curling_league_sabbaticals',
    'partner_member_id',
    'partner_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL',
    execSQL,
  );
  await execSQL(
    db,
    'CREATE INDEX IF NOT EXISTS idx_curling_league_sabbaticals_partner_member_id ON curling_league_sabbaticals(partner_member_id)',
  );
}

const leagueBootstrapColumnsPg: string[] = [
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS session_id INTEGER REFERENCES curling_sessions(id) ON DELETE SET NULL',
  "ALTER TABLE leagues ADD COLUMN IF NOT EXISTS league_type TEXT NOT NULL DEFAULT 'standard'",
  "ALTER TABLE leagues ADD COLUMN IF NOT EXISTS capacity_type TEXT NOT NULL DEFAULT 'individual'",
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS capacity_value INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS registration_fee_minor INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS registration_fee_override_minor INTEGER',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS requires_club_membership INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS min_experience_years DOUBLE PRECISION',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS max_experience_years DOUBLE PRECISION',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS min_age INTEGER',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS max_age INTEGER',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS first_day_of_play DATE',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS last_day_of_play DATE',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS allows_waitlist INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS waitlist_id INTEGER REFERENCES league_waitlists(id) ON DELETE SET NULL',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS is_play_in_based INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS is_junior_recreational INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS exempt_from_return_quota INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS play_in_spot_count INTEGER NOT NULL DEFAULT 2',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS allows_sabbatical INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS allows_drop_ins INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS drop_in_fee_minor INTEGER',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS predecessor_league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS successor_league_id INTEGER REFERENCES leagues(id) ON DELETE SET NULL',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS public_notes TEXT',
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS additional_rules_url TEXT',
  "ALTER TABLE leagues ADD COLUMN IF NOT EXISTS team_formation TEXT NOT NULL DEFAULT 'coordinator'",
  'ALTER TABLE leagues ADD COLUMN IF NOT EXISTS draw_duration_minutes INTEGER NOT NULL DEFAULT 120',
];

const registrationMembershipPaymentColumnsPg: string[] = [
  "ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS membership_option TEXT NOT NULL DEFAULT 'none'",
  "ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS ice_privileges_choice TEXT NOT NULL DEFAULT 'none'",
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS experience_type TEXT',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS experience_self_reported_years DOUBLE PRECISION',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS student_discount_claimed INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS student_institution TEXT',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS reciprocal_discount_claimed INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS reciprocal_club_name TEXT',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS last_fee_preview_json JSONB',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS payment_decision_json JSONB',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMP',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS desired_league_count INTEGER',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS basic_ice_fallback_interest INTEGER CHECK(basic_ice_fallback_interest IN (0, 1))',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS tuesday_backup_waitlist_id INTEGER REFERENCES league_waitlists(id) ON DELETE SET NULL',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS membership_committee_comments TEXT',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS name_tag_replacement_quantity INTEGER',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS usa_curling_membership_opt_in INTEGER',
  'ALTER TABLE curling_registrations ADD COLUMN IF NOT EXISTS uswca_membership_opt_in INTEGER',
];

const waitlistOfferColumnsPg: string[] = [
  'ALTER TABLE waitlist_offers ADD COLUMN IF NOT EXISTS response_token TEXT',
  'ALTER TABLE waitlist_offers ADD COLUMN IF NOT EXISTS cancellation_reason TEXT',
  'ALTER TABLE waitlist_offers ADD COLUMN IF NOT EXISTS staff_notes TEXT',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_offers_response_token ON waitlist_offers(response_token)',
];

const registrationInvoiceColumnsPg: string[] = [
  'ALTER TABLE registration_invoices ADD COLUMN IF NOT EXISTS offline_payment_note TEXT',
  'ALTER TABLE registration_invoices ADD COLUMN IF NOT EXISTS offline_recorded_by_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL',
];

const registrationSelectionColumnsPg: string[] = [
  'ALTER TABLE registration_selections ADD COLUMN IF NOT EXISTS team_roster_placements TEXT',
];

const waitlistEntryColumnsPg: string[] = [
  'ALTER TABLE waitlist_entries ADD COLUMN IF NOT EXISTS team_roster_text TEXT',
  'ALTER TABLE waitlist_entries ADD COLUMN IF NOT EXISTS team_roster_placements TEXT',
  'ALTER TABLE waitlist_entries ADD COLUMN IF NOT EXISTS waitlist_id INTEGER REFERENCES league_waitlists(id) ON DELETE CASCADE',
  'ALTER TABLE waitlist_entries ADD COLUMN IF NOT EXISTS priority_rank INTEGER',
  'ALTER TABLE waitlist_entries ADD COLUMN IF NOT EXISTS desired_league_count INTEGER',
  // Indexed here rather than in the CREATE TABLE block, which is skipped for an
  // existing table and so would run before the column is added.
  'CREATE INDEX IF NOT EXISTS idx_waitlist_entries_priority_rank ON waitlist_entries(priority_rank)',
];

/**
 * Columns retired by the league priority redesign. Dropped rather than left in
 * place because `entry_type` is NOT NULL and would block inserts.
 */
const retiredColumns: Array<{ table: string; column: string; indexes?: string[] }> = [
  {
    table: 'waitlist_entries',
    column: 'entry_type',
    indexes: ['idx_waitlist_entries_entry_type'],
  },
  {
    table: 'waitlist_entries',
    column: 'replaces_lineage_start_league_id',
    indexes: ['idx_waitlist_entries_replaces_lineage_start_league_id'],
  },
  { table: 'waitlist_entries', column: 'original_replaces_league_id' },
  { table: 'waitlist_entries', column: 'desired_add_waitlist_league_count' },
  { table: 'waitlist_entries', column: 'add_waitlist_priority_rank' },
  { table: 'waitlist_entries', column: 'offer_response_preference' },
  { table: 'curling_registrations', column: 'desired_add_waitlist_league_count' },
  { table: 'league_entry_team_members', column: 'entry_type' },
  { table: 'league_entry_team_members', column: 'replaces_league_id' },
];

async function dropRetiredColumns(db: DatabaseAdapter, execSQL: (d: DatabaseAdapter, s: string) => Promise<void>) {
  for (const retired of retiredColumns) {
    for (const indexName of retired.indexes ?? []) {
      try {
        await execSQL(db, `DROP INDEX IF EXISTS ${indexName}`);
      } catch {
        /* index may not exist on fresh installs */
      }
    }
    try {
      await execSQL(db, `ALTER TABLE ${retired.table} DROP COLUMN IF EXISTS ${retired.column}`);
    } catch {
      /* column already absent on fresh installs */
    }
  }
}

function dropRetiredColumnsSync(db: DatabaseAdapter, execSQLSync: (d: DatabaseAdapter, s: string) => void) {
  for (const retired of retiredColumns) {
    for (const indexName of retired.indexes ?? []) {
      try {
        execSQLSync(db, `DROP INDEX IF EXISTS ${indexName}`);
      } catch {
        /* index may not exist on fresh installs */
      }
    }
    try {
      execSQLSync(db, `ALTER TABLE ${retired.table} DROP COLUMN IF EXISTS ${retired.column}`);
    } catch {
      /* column already absent on fresh installs */
    }
  }
}

async function ensureLeagueBootstrapPostgres(db: DatabaseAdapter, execSQL: (d: DatabaseAdapter, s: string) => Promise<void>) {
  for (const ddl of leagueBootstrapColumnsPg) {
    await execSQL(db, ddl);
  }
  try {
    await execSQL(
      db,
      'ALTER TABLE leagues ALTER COLUMN min_experience_years TYPE DOUBLE PRECISION USING min_experience_years::double precision'
    );
  } catch {
    /* column may already be double precision or absent on fresh installs */
  }
  await execSQL(
    db,
    `UPDATE leagues SET draw_duration_minutes = 90 WHERE format = 'doubles' AND draw_duration_minutes = 120`
  );
  await seedLeagueFeeOverridesIfNeeded(db, execSQL);
  await execSQL(
    db,
    `
    CREATE INDEX IF NOT EXISTS idx_leagues_session_id ON leagues(session_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_predecessor_league_id ON leagues(predecessor_league_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_successor_league_id ON leagues(successor_league_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_league_type ON leagues(league_type);
    CREATE INDEX IF NOT EXISTS idx_leagues_waitlist_id ON leagues(waitlist_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_waitlist_id ON leagues(waitlist_id);
    `
  );
}

async function ensureRegistrationMembershipPaymentPostgres(db: DatabaseAdapter, execSQL: (d: DatabaseAdapter, s: string) => Promise<void>) {
  for (const ddl of registrationMembershipPaymentColumnsPg) {
    await execSQL(db, ddl);
  }
}

async function ensureWaitlistOfferPostgres(db: DatabaseAdapter, execSQL: (d: DatabaseAdapter, s: string) => Promise<void>) {
  for (const ddl of waitlistOfferColumnsPg) {
    await execSQL(db, ddl);
  }
}

async function ensureRegistrationInvoicePostgres(db: DatabaseAdapter, execSQL: (d: DatabaseAdapter, s: string) => Promise<void>) {
  for (const ddl of registrationInvoiceColumnsPg) {
    await execSQL(db, ddl);
  }
}

async function ensureWaitlistEntryPostgres(db: DatabaseAdapter, execSQL: (d: DatabaseAdapter, s: string) => Promise<void>) {
  for (const ddl of waitlistEntryColumnsPg) {
    await execSQL(db, ddl);
  }
}

/**
 * Ensures registration tables and columns exist. Uses CREATE TABLE IF NOT EXISTS
 * and additive ALTERs only — never drops live registration data.
 */
export async function ensureCurlingRegistrationBootstrap(
  db: DatabaseAdapter,
  execSQL: (d: DatabaseAdapter, s: string) => Promise<void>
): Promise<void> {
  await ensureMemberDemographicColumns(db, execSQL);
  await execSQL(db, curlingRegistrationDDLForDialect(Boolean(db.isAsync?.())));
  if (db.isAsync()) {
    await ensureRegistrationMembershipPaymentPostgres(db, execSQL);
    await ensureRegistrationInvoicePostgres(db, execSQL);
    await ensureWaitlistOfferPostgres(db, execSQL);
    await ensureWaitlistEntryPostgres(db, execSQL);
    await execSQL(
      db,
      'ALTER TABLE curling_league_sabbaticals ADD COLUMN IF NOT EXISTS partner_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL',
    );
    await execSQL(
      db,
      'CREATE INDEX IF NOT EXISTS idx_curling_league_sabbaticals_partner_member_id ON curling_league_sabbaticals(partner_member_id)',
    );
    for (const ddl of registrationSelectionColumnsPg) {
      await execSQL(db, ddl);
    }
    await ensureLeagueBootstrapPostgres(db, execSQL);
    await ensureLeagueWaitlistSchema(db, execSQL);
    await execSQL(db, leagueEntryDDLForDialect(true));
  } else {
    await sqliteEnsureRegistrationMembershipPaymentColumns(db, execSQL);
    await sqliteEnsureRegistrationInvoiceColumns(db, execSQL);
    await sqliteEnsureWaitlistOfferColumns(db, execSQL);
    await sqliteEnsureWaitlistEntryColumns(db, execSQL);
    await sqliteEnsureLeagueSabbaticalColumns(db, execSQL);
    await sqliteEnsureRegistrationSelectionColumns(db, execSQL);
    await sqliteEnsureLeaguesRegistrationColumns(db, execSQL);
    await ensureLeagueWaitlistSchema(db, execSQL);
    await execSQL(db, leagueEntryDDLForDialect(false));
  }
  await dropRetiredColumns(db, execSQL);
}

export function ensureCurlingRegistrationBootstrapSync(
  db: DatabaseAdapter,
  execSQLSync: (d: DatabaseAdapter, s: string) => void
): void {
  ensureMemberDemographicColumnsSync(db, execSQLSync);
  execSQLSync(db, curlingRegistrationDDLForDialect(false));

  const registrationStmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(curling_registrations)`);
  const registrationCols = registrationStmt.all() as { name?: string | null }[];
  const registrationNames = new Set(registrationCols.map((c) => String(c.name)));
  for (const col of registrationMembershipPaymentColumnsSQLite) {
    if (!registrationNames.has(col.name)) {
      execSQLSync(db, `ALTER TABLE curling_registrations ADD COLUMN ${col.ddl}`);
    }
  }

  const waitlistOfferStmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(waitlist_offers)`);
  const waitlistOfferCols = waitlistOfferStmt.all() as { name?: string | null }[];
  const waitlistOfferNames = new Set(waitlistOfferCols.map((c) => String(c.name)));
  for (const col of waitlistOfferColumnsSQLite) {
    if (!waitlistOfferNames.has(col.name)) {
      execSQLSync(db, `ALTER TABLE waitlist_offers ADD COLUMN ${col.ddl}`);
    }
  }
  execSQLSync(db, `CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_offers_response_token ON waitlist_offers(response_token)`);

  const invoiceStmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(registration_invoices)`);
  const invoiceCols = invoiceStmt.all() as { name?: string | null }[];
  const invoiceNames = new Set(invoiceCols.map((c) => String(c.name)));
  for (const col of registrationInvoiceColumnsSQLite) {
    if (!invoiceNames.has(col.name)) {
      execSQLSync(db, `ALTER TABLE registration_invoices ADD COLUMN ${col.ddl}`);
    }
  }

  const waitlistEntryStmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(waitlist_entries)`);
  const waitlistEntryCols = waitlistEntryStmt.all() as { name?: string | null }[];
  const waitlistEntryNames = new Set(waitlistEntryCols.map((c) => String(c.name)));
  for (const col of waitlistEntryColumnsSQLite) {
    if (!waitlistEntryNames.has(col.name)) {
      execSQLSync(db, `ALTER TABLE waitlist_entries ADD COLUMN ${col.ddl}`);
    }
  }
  execSQLSync(db, 'CREATE INDEX IF NOT EXISTS idx_waitlist_entries_priority_rank ON waitlist_entries(priority_rank)');

  const sabbaticalStmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(curling_league_sabbaticals)`);
  const sabbaticalCols = sabbaticalStmt.all() as { name?: string | null }[];
  const sabbaticalNames = new Set(sabbaticalCols.map((c) => String(c.name)));
  if (!sabbaticalNames.has('partner_member_id')) {
    execSQLSync(
      db,
      'ALTER TABLE curling_league_sabbaticals ADD COLUMN partner_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL',
    );
  }
  execSQLSync(
    db,
    'CREATE INDEX IF NOT EXISTS idx_curling_league_sabbaticals_partner_member_id ON curling_league_sabbaticals(partner_member_id)',
  );

  const leagueStmt = db.prepare<{ name?: string | null }>(`PRAGMA table_info(leagues)`);
  const leagueCols = leagueStmt.all() as { name?: string | null }[];
  const leagueNames = new Set(leagueCols.map((c) => String(c.name)));
  for (const col of leagueBootstrapColumnsSQLite) {
    if (!leagueNames.has(col.name)) {
      execSQLSync(db, `ALTER TABLE leagues ADD COLUMN ${col.ddl}`);
    }
  }
  execSQLSync(
    db,
    `UPDATE leagues SET draw_duration_minutes = 90 WHERE format = 'doubles' AND draw_duration_minutes = 120`
  );
  seedLeagueFeeOverridesIfNeededSync(db, execSQLSync);
  execSQLSync(
    db,
    `
    CREATE INDEX IF NOT EXISTS idx_leagues_session_id ON leagues(session_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_predecessor_league_id ON leagues(predecessor_league_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_successor_league_id ON leagues(successor_league_id);
    CREATE INDEX IF NOT EXISTS idx_leagues_league_type ON leagues(league_type);
    CREATE INDEX IF NOT EXISTS idx_leagues_waitlist_id ON leagues(waitlist_id);
    `
  );
  execSQLSync(db, leagueEntryDDLForDialect(false));
  dropRetiredColumnsSync(db, execSQLSync);
}
