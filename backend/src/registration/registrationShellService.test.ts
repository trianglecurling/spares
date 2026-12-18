import { describe, expect, test } from 'bun:test';
import {
  RegistrationShellValidationError,
  curlerDemographicsAreComplete,
  isMinorOnRegistrationDate,
  pickDefaultRegistrationWindowIds,
  validateDemographics,
  validateGuardian,
} from './registrationShellService.js';

describe('registration shell validation', () => {
  test('demographics require valid email', () => {
    expect(() =>
      validateDemographics({
        firstName: 'Jamie',
        lastName: 'Curler',
        email: 'not-an-email',
        phone: '919-555-0100',
        mailingAddress: '123 Curling Way',
        emergencyContactName: 'Alex Curler',
        emergencyContactPhone: '919-555-0110',
        preferredPronouns: 'She/Her',
      })
    ).toThrow(RegistrationShellValidationError);
  });

  test('complete demographics and guardian fields pass validation', () => {
    expect(() =>
      validateDemographics({
        firstName: 'Jamie',
        lastName: 'Curler',
        email: 'jamie@example.com',
        phone: '919-555-0100',
        mailingAddress: '123 Curling Way',
        emergencyContactName: 'Alex Curler',
        emergencyContactPhone: '919-555-0110',
        preferredPronouns: 'She/Her',
      })
    ).not.toThrow();

    expect(() =>
      validateDemographics({
        firstName: 'Jamie',
        lastName: 'Curler',
        email: 'jamie@example.com',
        phone: '919-555-0100',
        mailingAddress: '123 Curling Way',
        emergencyContactName: 'Alex Curler',
        emergencyContactPhone: '919-555-0110',
      })
    ).not.toThrow();

    expect(() =>
      validateGuardian({
        firstName: 'Pat',
        lastName: 'Guardian',
        email: 'pat@example.com',
        phone: '919-555-0120',
      })
    ).not.toThrow();
  });

  test('curlerDemographicsAreComplete detects complete and incomplete payloads', () => {
    expect(
      curlerDemographicsAreComplete({
        firstName: 'Jamie',
        lastName: 'Curler',
        email: 'jamie@example.com',
        phone: '919-555-0100',
        mailingAddress: '123 Curling Way',
        emergencyContactName: 'Alex Curler',
        emergencyContactPhone: '919-555-0110',
        preferredPronouns: 'She/Her',
      }),
    ).toBe(true);

    expect(
      curlerDemographicsAreComplete({
        firstName: 'Jamie',
        lastName: 'Curler',
        email: 'jamie@example.com',
      }),
    ).toBe(false);
  });

  test('demographics reject a future date of birth', () => {
    let caught: unknown;
    try {
      validateDemographics({
        firstName: 'Jamie',
        lastName: 'Curler',
        dateOfBirth: '2963-01-15',
        email: 'jamie@example.com',
        phone: '919-555-0100',
        mailingAddress: '123 Curling Way',
        emergencyContactName: 'Alex Curler',
        emergencyContactPhone: '919-555-0110',
        preferredPronouns: 'She/Her',
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RegistrationShellValidationError);
    expect((caught as RegistrationShellValidationError).details.dateOfBirth).toBe(
      'Date of birth cannot be in the future.',
    );
  });

  test('minor status is based on registration date', () => {
    const today = new Date();
    const minorYear = today.getUTCFullYear() - 17;
    const adultYear = today.getUTCFullYear() - 19;
    const month = String(today.getUTCMonth() + 1).padStart(2, '0');
    const day = String(today.getUTCDate()).padStart(2, '0');

    expect(isMinorOnRegistrationDate(`${minorYear}-${month}-${day}`)).toBe(true);
    expect(isMinorOnRegistrationDate(`${adultYear}-${month}-${day}`)).toBe(false);
  });
});

describe('pickDefaultRegistrationWindowIds', () => {
  const fall2026 = { id: 10, seasonId: 1, startDate: '2026-09-15', endDate: '2026-12-20' };
  const winter2027 = { id: 11, seasonId: 1, startDate: '2027-01-10', endDate: '2027-04-15' };
  const fall2027 = { id: 12, seasonId: 2, startDate: '2027-09-15', endDate: '2027-12-20' };
  const nowMs = Date.parse('2026-12-18T17:00:00Z');
  const today = '2026-12-18';

  const fallClosedTransitions = [
    { seasonId: 1, sessionId: 10, state: 'priority' as const, effectiveAtMs: Date.parse('2026-08-01T12:00:00Z') },
    { seasonId: 1, sessionId: 10, state: 'open' as const, effectiveAtMs: Date.parse('2026-08-15T12:00:00Z') },
    { seasonId: 1, sessionId: 10, state: 'closed' as const, effectiveAtMs: Date.parse('2026-09-01T12:00:00Z') },
  ];

  test('advances from a closed previous session to the next upcoming session when early access is active', () => {
    const selected = pickDefaultRegistrationWindowIds({
      sessions: [fall2026, winter2027, fall2027],
      transitions: fallClosedTransitions,
      nowMs,
      today,
      preferUpcomingForEarlyAccess: true,
    });
    expect(selected).toEqual({ seasonId: 1, sessionId: 11 });
  });

  test('keeps the latest transition session for non-early-access callers so completed-session views stay stable', () => {
    const selected = pickDefaultRegistrationWindowIds({
      sessions: [fall2026, winter2027, fall2027],
      transitions: fallClosedTransitions,
      nowMs,
      today,
      preferUpcomingForEarlyAccess: false,
    });
    expect(selected).toEqual({ seasonId: 1, sessionId: 10 });
  });

  test('keeps the upcoming session when its future registration transitions are already scheduled', () => {
    const selected = pickDefaultRegistrationWindowIds({
      sessions: [fall2026, winter2027, fall2027],
      transitions: [
        ...fallClosedTransitions,
        { seasonId: 1, sessionId: 11, state: 'priority', effectiveAtMs: Date.parse('2026-12-22T12:00:00Z') },
        { seasonId: 1, sessionId: 11, state: 'open', effectiveAtMs: Date.parse('2027-01-02T12:00:00Z') },
        { seasonId: 1, sessionId: 11, state: 'closed', effectiveAtMs: Date.parse('2027-01-08T12:00:00Z') },
      ],
      nowMs,
      today,
      preferUpcomingForEarlyAccess: true,
    });
    expect(selected).toEqual({ seasonId: 1, sessionId: 11 });
  });

  test('does not advance past a session whose registration is currently open', () => {
    const selected = pickDefaultRegistrationWindowIds({
      sessions: [fall2026, winter2027],
      transitions: [
        { seasonId: 1, sessionId: 10, state: 'priority', effectiveAtMs: Date.parse('2026-12-10T12:00:00Z') },
        { seasonId: 1, sessionId: 10, state: 'open', effectiveAtMs: Date.parse('2026-12-15T12:00:00Z') },
      ],
      nowMs,
      today,
      preferUpcomingForEarlyAccess: true,
    });
    expect(selected).toEqual({ seasonId: 1, sessionId: 10 });
  });

  test('picks the earliest upcoming session when no transitions exist yet', () => {
    const selected = pickDefaultRegistrationWindowIds({
      sessions: [fall2026, winter2027, fall2027],
      transitions: [],
      nowMs,
      today,
      preferUpcomingForEarlyAccess: true,
    });
    expect(selected).toEqual({ seasonId: 1, sessionId: 11 });
  });

  test('stays on a future session that only has a closed transition and has not started or opened yet', () => {
    const selected = pickDefaultRegistrationWindowIds({
      sessions: [fall2026, winter2027, fall2027],
      transitions: [
        ...fallClosedTransitions,
        { seasonId: 1, sessionId: 11, state: 'closed', effectiveAtMs: Date.parse('2026-12-01T12:00:00Z') },
      ],
      nowMs,
      today,
      preferUpcomingForEarlyAccess: true,
    });
    expect(selected).toEqual({ seasonId: 1, sessionId: 11 });
  });
});
