import { describe, expect, test } from 'bun:test';
import {
  formatEstimatedTotalRange,
  formatWaitlistPositionSuffix,
  prefillGuardianFields,
  projectedWaitlistPosition,
  registrationAmountIsEstimated,
  waitlistEntryCountLabel,
} from './registrationViewEditShared';

const currency = (amountMinor: number) => `$${(amountMinor / 100).toFixed(2)}`;

describe('registration waitlist display helpers', () => {
  test('projected position is one more than the active entry count', () => {
    expect(projectedWaitlistPosition(0)).toBe(1);
    expect(projectedWaitlistPosition(4)).toBe(5);
  });

  test('an unknown entry count still projects the first position', () => {
    expect(projectedWaitlistPosition(null)).toBe(1);
  });

  test('an existing entry shows its actual position', () => {
    expect(formatWaitlistPositionSuffix({ isExisting: true, position: 3, activeWaitlistEntryCount: 10 })).toBe(
      '(position #3)',
    );
  });

  test('a league the registrant has not joined yet shows the projected position', () => {
    expect(formatWaitlistPositionSuffix({ isExisting: false, activeWaitlistEntryCount: 7 })).toBe('(position #8)');
  });

  test('no position is shown when nothing is known about the queue', () => {
    expect(formatWaitlistPositionSuffix({ isExisting: true })).toBeNull();
  });

  test('the entry count label is singular for one entry', () => {
    expect(waitlistEntryCountLabel(1)).toBe('1 entry on waitlist');
    expect(waitlistEntryCountLabel(3)).toBe('3 entries on waitlist');
  });
});

describe('estimated total range formatting', () => {
  test('a settled total is shown as a single amount', () => {
    expect(formatEstimatedTotalRange(12500, 12500, currency)).toBe('$125.00');
  });

  test('an unsettled total is shown as a range', () => {
    expect(formatEstimatedTotalRange(12500, 42500, currency)).toBe('$125.00 – $425.00');
  });

  test('awaiting_payment is treated as settled amount due rather than an estimate', () => {
    expect(
      registrationAmountIsEstimated({
        registrationStatus: 'awaiting_placement',
        paymentStatus: 'deferred',
      }),
    ).toBe(true);
    expect(
      registrationAmountIsEstimated({
        registrationStatus: 'awaiting_payment',
        paymentStatus: 'awaiting_payment',
      }),
    ).toBe(false);
  });
});

describe('prefillGuardianFields', () => {
  const emptyReg = {
    guardian_first_name: null,
    guardian_last_name: null,
    guardian_email: null,
    guardian_phone: null,
  };

  test('prefers values already saved on the draft over member defaults', () => {
    expect(
      prefillGuardianFields({
        registration: {
          guardian_first_name: 'Draft',
          guardian_last_name: 'Parent',
          guardian_email: 'draft@example.com',
          guardian_phone: '919-555-0001',
        },
        curler: {
          id: 2,
          firstName: 'Kid',
          lastName: 'Curler',
          email: 'kid@example.com',
          phone: '919-555-0002',
          dateOfBirth: '2014-05-01',
          guardianFirstName: 'Stored',
          guardianLastName: 'Guardian',
          guardianEmail: 'stored@example.com',
          guardianPhone: '919-555-0003',
        },
        submitter: null,
        isStaffCreate: false,
        submitterIsMinor: false,
      }),
    ).toEqual({
      firstName: 'Draft',
      lastName: 'Parent',
      email: 'draft@example.com',
      phone: '919-555-0001',
    });
  });

  test('prefills from the minor curler profile when the draft has no guardian yet', () => {
    expect(
      prefillGuardianFields({
        registration: emptyReg,
        curler: {
          id: 2,
          firstName: 'Kid',
          lastName: 'Curler',
          email: 'kid@example.com',
          phone: '919-555-0002',
          dateOfBirth: '2014-05-01',
          guardianFirstName: 'Stored',
          guardianLastName: 'Guardian',
          guardianEmail: 'stored@example.com',
          guardianPhone: '919-555-0003',
        },
        submitter: {
          id: 1,
          firstName: 'Admin',
          lastName: 'Staff',
          email: 'admin@example.com',
          phone: '919-555-9999',
          dateOfBirth: '1985-01-01',
        },
        isStaffCreate: true,
        submitterIsMinor: false,
      }),
    ).toEqual({
      firstName: 'Stored',
      lastName: 'Guardian',
      email: 'stored@example.com',
      phone: '919-555-0003',
    });
  });

  test('falls back to adult submitter in self-service registration when curler has no stored guardian', () => {
    expect(
      prefillGuardianFields({
        registration: emptyReg,
        curler: {
          id: 2,
          firstName: 'Kid',
          lastName: 'Curler',
          email: 'parent@example.com',
          phone: '919-555-0002',
          dateOfBirth: '2014-05-01',
        },
        submitter: {
          id: 1,
          firstName: 'Pat',
          lastName: 'Parent',
          email: 'parent@example.com',
          phone: '919-555-1234',
          dateOfBirth: '1985-01-01',
        },
        isStaffCreate: false,
        submitterIsMinor: false,
      }),
    ).toEqual({
      firstName: 'Pat',
      lastName: 'Parent',
      email: 'parent@example.com',
      phone: '919-555-1234',
    });
  });

  test('does not prefill staff member details in staff-create mode when curler has no stored guardian', () => {
    expect(
      prefillGuardianFields({
        registration: emptyReg,
        curler: {
          id: 2,
          firstName: 'Kid',
          lastName: 'Curler',
          email: 'kid@example.com',
          phone: '919-555-0002',
          dateOfBirth: '2014-05-01',
        },
        submitter: {
          id: 1,
          firstName: 'Admin',
          lastName: 'Staff',
          email: 'admin@example.com',
          phone: '919-555-9999',
          dateOfBirth: '1985-01-01',
        },
        isStaffCreate: true,
        submitterIsMinor: false,
      }),
    ).toEqual({
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
    });
  });
});
