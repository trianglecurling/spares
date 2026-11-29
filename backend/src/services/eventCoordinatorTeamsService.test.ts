import { describe, expect, test } from 'bun:test';
import { EventServiceError } from './eventServiceError.js';
import {
  collectDrawRegistrationIds,
  drawHasRegistrationSeeds,
  resolveEventTeamManagement,
  validateCoordinatorTeamDrafts,
} from './eventCoordinatorTeamsService.js';

const foursSlots = (ids: Array<number | null>) =>
  ['lead', 'second', 'third', 'fourth'].map((slotCode, index) => ({
    slotCode,
    registrationId: ids[index] ?? null,
  }));

describe('resolveEventTeamManagement', () => {
  test('defaults bonspiels to registrant-managed teams', () => {
    expect(resolveEventTeamManagement(['bonspiel'], null)).toBe('registrant');
    expect(resolveEventTeamManagement(['bonspiel'], 'coordinator')).toBe('coordinator');
  });

  test('clears the setting when the event is not a bonspiel', () => {
    expect(resolveEventTeamManagement(['juniors'], 'coordinator')).toBeNull();
  });
});

describe('validateCoordinatorTeamDrafts', () => {
  test('allows vacant spots and one assignment per registrant', () => {
    const teams = validateCoordinatorTeamDrafts(
      'fours',
      [{ teamName: '  Hammers  ', slots: foursSlots([1, null, 2, null]) }],
      new Set([1, 2]),
    );
    expect(teams[0]?.teamName).toBe('Hammers');
    expect(teams[0]?.slots.map((slot) => slot.registrationId)).toEqual([1, null, 2, null]);
  });

  test('rejects a registrant placed twice', () => {
    expect(() =>
      validateCoordinatorTeamDrafts(
        'doubles',
        [
          {
            teamName: 'A',
            slots: [
              { slotCode: 'player1', registrationId: 5 },
              { slotCode: 'player2', registrationId: 5 },
            ],
          },
        ],
        new Set([5]),
      ),
    ).toThrow(EventServiceError);
  });

  test('rejects someone who is not a confirmed registrant', () => {
    expect(() =>
      validateCoordinatorTeamDrafts('doubles', [
        {
          teamName: 'A',
          slots: [
            { slotCode: 'player1', registrationId: 9 },
            { slotCode: 'player2', registrationId: null },
          ],
        },
      ], new Set([1])),
    ).toThrow(/confirmed registrant or Vacant/);
  });
});

describe('collectDrawRegistrationIds', () => {
  test('finds seeded teams in games and pools', () => {
    const ids = collectDrawRegistrationIds(
      JSON.stringify({
        games: { a: { slots: [{ sourceType: 'registration', registrationId: 4 }] } },
        pools: [{ entries: [{ source: { sourceType: 'registration', registrationId: 8 } }] }],
      }),
    );
    expect([...ids].sort()).toEqual([4, 8]);
    expect(drawHasRegistrationSeeds('{"sourceType":"registration"}')).toBe(true);
    expect(drawHasRegistrationSeeds('{"sourceType":"tbd"}')).toBe(false);
  });
});
