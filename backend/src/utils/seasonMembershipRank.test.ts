import { describe, expect, test } from 'bun:test';
import {
  preferredHeldSeasonMembership,
  resolveExistingSeasonMembership,
} from './seasonMembershipRank';

describe('season membership rank', () => {
  test('prefers regular over social and junior recreational for the same season', () => {
    expect(
      resolveExistingSeasonMembership([
        { membershipType: 'social' },
        { membershipType: 'junior_recreational' },
        { membershipType: 'regular' },
      ]),
    ).toBe('regular');
    expect(resolveExistingSeasonMembership([{ membershipType: 'social' }])).toBe('social');
    expect(resolveExistingSeasonMembership([])).toBeNull();
  });

  test('same end date prefers regular so an upgrade is not still social', () => {
    expect(
      preferredHeldSeasonMembership([
        { membershipType: 'social', endsAt: '2027-05-31' },
        { membershipType: 'regular', endsAt: '2027-05-31' },
      ])?.membershipType,
    ).toBe('regular');
  });

  test('a later season outranks an older regular membership', () => {
    expect(
      preferredHeldSeasonMembership([
        { membershipType: 'regular', endsAt: '2026-05-31' },
        { membershipType: 'social', endsAt: '2027-05-31' },
      ])?.membershipType,
    ).toBe('social');
  });
});
