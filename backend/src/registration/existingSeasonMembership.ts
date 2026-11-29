import { and, eq, inArray } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import type { SeasonMembershipStatusSqlite } from '../db/drizzle-schema.js';
import {
  resolveExistingSeasonMembership,
  type SeasonMembershipTypeName,
} from '../utils/seasonMembershipRank.js';

const HELD_SEASON_MEMBERSHIP_STATUSES: SeasonMembershipStatusSqlite[] = ['pending', 'active'];

export type HeldSeasonMembershipRow = {
  memberId: number;
  membershipType: SeasonMembershipTypeName;
  sourceRegistrationId: number | null;
};

/**
 * Season membership already granted by another registration.
 * Rows created by `excludeRegistrationId` are ignored so the registration that
 * purchased the membership is still billed for it.
 */
export async function loadExistingSeasonMembershipForRegistration(input: {
  memberId: number;
  seasonId: number;
  excludeRegistrationId?: number;
}): Promise<SeasonMembershipTypeName | null> {
  const rows = await loadHeldSeasonMembershipsForMembers({
    seasonId: input.seasonId,
    memberIds: [input.memberId],
  });
  return resolveExistingSeasonMembership(
    rows.filter(
      (row) =>
        row.memberId === input.memberId &&
        (input.excludeRegistrationId == null || row.sourceRegistrationId !== input.excludeRegistrationId),
    ),
  );
}

export async function loadHeldSeasonMembershipsForMembers(input: {
  seasonId: number;
  memberIds: number[];
}): Promise<HeldSeasonMembershipRow[]> {
  if (input.memberIds.length === 0) return [];
  const { db, schema } = getDrizzleDb();
  const rows = await db
    .select({
      memberId: schema.seasonMemberships.member_id,
      membershipType: schema.seasonMemberships.membership_type,
      sourceRegistrationId: schema.seasonMemberships.source_registration_id,
    })
    .from(schema.seasonMemberships)
    .where(
      and(
        eq(schema.seasonMemberships.season_id, input.seasonId),
        inArray(schema.seasonMemberships.member_id, input.memberIds),
        inArray(schema.seasonMemberships.status, HELD_SEASON_MEMBERSHIP_STATUSES),
      ),
    );
  return rows;
}
