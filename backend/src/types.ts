type DbDate = string | Date;

export type MemberMembershipStatus = {
  validThrough: string | null;
  isSocialMember: boolean;
  isSpareOnly: boolean;
  isActive: boolean;
};

export type ScopeEffect = 'allow' | 'deny';

export interface ScopeContext {
  resourceType?: string | null;
  resourceId?: number | null;
}

export interface AuthzRule {
  scope: string;
  effect: ScopeEffect;
  resourceType?: string | null;
  resourceId?: number | null;
}

export interface AuthzClaims {
  roleCodes: string[];
  roleNames: string[];
  scopeRules: AuthzRule[];
  isServerAdmin: boolean;
}

export interface Member {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  first_name?: string | null;
  last_name?: string | null;
  date_of_birth?: DbDate | null;
  mailing_address?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  preferred_pronouns?: string | null;
  usa_curling_competition_gender?: string | null;
  usa_curling_membership_opt_in?: number | null;
  uswca_membership_opt_in?: number | null;
  usa_curling_membership_number?: string | null;
  name_tag_name?: string | null;
  name_tag_include_pronouns?: number | null;
  guardian_first_name?: string | null;
  guardian_last_name?: string | null;
  guardian_email?: string | null;
  guardian_phone?: string | null;
  lifetime_member?: number;
  is_server_admin: number;
  is_calendar_admin?: number;
  is_content_admin?: number;
  is_sponsor_admin?: number;
  opted_in_sms: number;
  email_subscribed: number;
  email_visible: number;
  phone_visible: number;
  theme_preference: string | null;
  baseline_other_club_experience_years?: number;
  baseline_club_experience_years?: number;
  account_kind?: string | null;
  created_at: DbDate;
  updated_at: DbDate;
  authz?: AuthzClaims;
  membershipStatus?: MemberMembershipStatus;
  /** When true, permission helpers must not use legacy flags or email-based server admin outside {@link AuthzClaims}. */
  impersonationSession?: boolean;
}

export interface AuthCode {
  id: number;
  contact: string;
  code: string;
  expires_at: string;
  used: number;
  created_at: string;
}

export interface AuthToken {
  id: number;
  member_id: number;
  token: string;
  expires_at: string;
  created_at: string;
}

export interface League {
  id: number;
  session_id: number | null;
  name: string;
  day_of_week: number;
  format: 'teams' | 'doubles' | 'instructional';
  start_date: DbDate;
  end_date: DbDate;
  draw_duration_minutes?: number;
  league_type: 'standard' | 'bring_your_own_team';
  capacity_type: 'individual' | 'team';
  capacity_value: number;
  registration_fee_minor: number;
  registration_fee_override_minor?: number | null;
  requires_club_membership: number;
  min_experience_years: number | null;
  max_experience_years?: number | null;
  min_age: number | null;
  max_age: number | null;
  first_day_of_play: DbDate | null;
  last_day_of_play: DbDate | null;
  allows_waitlist: number;
  is_play_in_based?: number;
  is_junior_recreational?: number;
  exempt_from_return_quota?: number;
  allows_sabbatical: number;
  allows_drop_ins?: number;
  drop_in_fee_minor?: number | null;
  teams_published?: number;
  predecessor_league_id: number | null;
  successor_league_id: number | null;
  public_notes?: string | null;
  additional_rules_url?: string | null;
  team_formation?: 'coordinator' | 'skips_draft';
  created_at: DbDate;
  updated_at: DbDate;
}

export interface LeagueDrawTime {
  id: number;
  league_id: number;
  draw_time: string;
}

export interface LeagueException {
  id: number;
  league_id: number;
  exception_date: DbDate;
}

export interface Sheet {
  id: number;
  name: string;
  sort_order: number;
  is_active: number;
  stone_color_1: string;
  stone_color_2: string;
  created_at: string;
  updated_at: string;
}

export interface LeagueDivision {
  id: number;
  league_id: number;
  name: string;
  sort_order: number;
  is_default: number;
  created_at: string;
  updated_at: string;
}

export interface LeagueTeam {
  id: number;
  league_id: number;
  division_id: number;
  name: string | null;
  created_at: string;
  updated_at: string;
}

export interface Game {
  id: number;
  league_id: number;
  team1_id: number;
  team2_id: number;
  game_date: DbDate | null;
  game_time: string | null;
  sheet_id: number | null;
  status: 'scheduled' | 'unscheduled';
  created_at: DbDate;
  updated_at: DbDate;
}

export interface LeagueExtraDraw {
  id: number;
  league_id: number;
  draw_date: DbDate;
  draw_time: string;
  created_at: DbDate;
}

export interface DrawSheetAvailability {
  id: number;
  league_id: number;
  draw_date: DbDate;
  draw_time: string;
  sheet_id: number;
  is_available: number;
  created_at: DbDate;
  updated_at: DbDate;
}

export interface TeamMember {
  id: number;
  team_id: number;
  member_id: number;
  role: 'lead' | 'second' | 'third' | 'fourth' | 'player1' | 'player2';
  is_skip: number;
  is_vice: number;
  created_at: string;
  updated_at: string;
}

export interface LeagueMemberRole {
  id: number;
  member_id: number;
  league_id: number | null;
  role: 'league_manager' | 'league_administrator';
  created_at: string;
  updated_at: string;
}

export interface LeagueRosterMember {
  id: number;
  league_id: number;
  member_id: number;
  created_at: string;
  updated_at: string;
}

export interface MemberAvailability {
  id: number;
  member_id: number;
  league_id: number;
  available: number;
  can_skip: number;
  created_at: DbDate;
  updated_at: DbDate;
}

export interface SpareRequest {
  id: number;
  requester_id: number;
  league_id: number | null;
  game_id: number | null;
  requested_for_name: string;
  requested_for_member_id: number | null;
  game_date: DbDate;
  game_time: string;
  position: 'lead' | 'second' | 'vice' | 'skip' | null;
  message: string | null;
  request_type: 'public' | 'private';
  status: 'open' | 'filled' | 'cancelled';
  filled_by_member_id: number | null;
  cancelled_by_member_id: number | null;
  filled_at: DbDate | null;
  created_at: DbDate;
  updated_at: DbDate;
}

export interface SpareRequestInvitation {
  id: number;
  spare_request_id: number;
  member_id: number;
  created_at: DbDate;
}

export interface SpareResponse {
  id: number;
  spare_request_id: number;
  member_id: number;
  comment: string | null;
  created_at: DbDate;
}

export interface JWTPayload {
  memberId: number;
  /** Real authenticated member when {@link memberId} is an impersonation target. */
  actorMemberId?: number;
  email: string | null;
  phone: string | null;
  isAdmin?: boolean;
  authz?: AuthzClaims;
  issuedAtEpochMs?: number;
}

export interface AuthenticatedMember {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  spareOnly: boolean;
  socialMember: boolean;
  isAdmin: boolean;
  isServerAdmin: boolean;
  isCalendarAdmin: boolean;
  isContentAdmin: boolean;
  isSponsorAdmin: boolean;
  leagueManagerLeagueIds: number[];
  /** Event ids this member is listed as an owner for (separate from events.manage). */
  ownedEventIds: number[];
  /** Credential ids this member is listed as a manager for (separate from credentials.manage). */
  managedCredentialIds: number[];
  /** Volunteer program ids this member is listed as a manager for (separate from volunteering.manage). */
  managedVolunteerProgramIds: number[];
  /** Donation collection ids this member is listed as a manager for (separate from donations.manage). */
  managedDonationCollectionIds: number[];
  isLeagueAdministrator: boolean;
  isLeagueAdministratorGlobal: boolean;
  roleCodes: string[];
  roleNames: string[];
  scopeRules: AuthzRule[];
  optedInSms: boolean;
  emailSubscribed: boolean;
  emailVisible: boolean;
  phoneVisible: boolean;
  themePreference: 'light' | 'dark' | 'system';
}

export interface MemberSummary {
  id: number;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  email: string | null;
  parentEmail?: string | null;
  phone: string | null;
  lifetimeMember?: boolean;
  isAdmin: boolean;
  isServerAdmin?: boolean;
  isCalendarAdmin?: boolean;
  isContentAdmin?: boolean;
  isSponsorAdmin?: boolean;
  isLeagueAdministratorGlobal?: boolean;
  isLastServerAdmin?: boolean;
  emailSubscribed: boolean;
  optedInSms: boolean;
  createdAt: string;
  emailVisible: boolean;
  phoneVisible: boolean;
  baselineOtherClubExperienceYears?: number;
  baselineClubExperienceYears?: number;
  leagues?: Array<{
    id: number;
    name: string;
    teamName: string | null;
  }>;
}

export interface SponsorshipLevel {
  id: number;
  name: string;
  amount: number;
  sort_order: number;
  created_at: DbDate;
  updated_at: DbDate;
}

export interface Sponsor {
  id: number;
  name: string;
  website_url: string;
  logo_file_id: number | null;
  contact_name: string | null;
  contact_email: string | null;
  created_at: DbDate;
  updated_at: DbDate;
}

export interface Sponsorship {
  id: number;
  sponsor_id: number;
  sponsorship_level_id: number;
  start_date: DbDate | null;
  end_date: DbDate | null;
  created_at: DbDate;
  updated_at: DbDate;
}
