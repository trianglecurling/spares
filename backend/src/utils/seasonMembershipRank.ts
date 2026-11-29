export type SeasonMembershipTypeName = 'regular' | 'social' | 'junior_recreational';

const SEASON_MEMBERSHIP_RANK: Record<SeasonMembershipTypeName, number> = {
  regular: 3,
  junior_recreational: 2,
  social: 1,
};

/** Best held membership when several rows exist for one season. Regular outranks the others. */
export function resolveExistingSeasonMembership(
  memberships: Array<{ membershipType: SeasonMembershipTypeName }>,
): SeasonMembershipTypeName | null {
  let best: SeasonMembershipTypeName | null = null;
  for (const membership of memberships) {
    if (!best || SEASON_MEMBERSHIP_RANK[membership.membershipType] > SEASON_MEMBERSHIP_RANK[best]) {
      best = membership.membershipType;
    }
  }
  return best;
}

/**
 * Current membership when rows can span seasons. Later end date wins.
 * The same end date prefers regular over junior recreational over social,
 * so a social-to-regular upgrade is not still reported as social.
 */
export function preferredHeldSeasonMembership<
  T extends { membershipType: SeasonMembershipTypeName; endsAt: string },
>(rows: T[]): T | null {
  if (rows.length === 0) return null;
  return [...rows].sort((left, right) => {
    const byEnd = right.endsAt.localeCompare(left.endsAt);
    if (byEnd !== 0) return byEnd;
    return SEASON_MEMBERSHIP_RANK[right.membershipType] - SEASON_MEMBERSHIP_RANK[left.membershipType];
  })[0] ?? null;
}
