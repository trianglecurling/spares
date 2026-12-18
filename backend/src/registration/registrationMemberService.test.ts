import { describe, expect, test } from 'bun:test';
import {
  isDeferredRegistrationPaymentState,
  orderMetadataWasNotStartedByRegistrant,
  registrationAmountDueMinor,
  registrationAmountPaidMinor,
  registrationDisplayedPaymentAmounts,
  registrationEstimatedMaximumDueMinor,
} from './registrationMemberService.js';

describe('registrationAmountDueMinor', () => {
  test('returns the invoice total while payment is still outstanding', () => {
    expect(
      registrationAmountDueMinor({
        invoiceStatus: 'awaiting_payment',
        invoiceTotalMinor: 12500,
        registrationStatus: 'awaiting_payment',
      }),
    ).toBe(12500);
  });

  test('returns zero when the invoice is paid, including staff-recorded offline payment', () => {
    expect(
      registrationAmountDueMinor({
        invoiceStatus: 'paid',
        invoiceTotalMinor: 12500,
        registrationStatus: 'confirmed',
      }),
    ).toBe(0);
  });

  test('returns zero for canceled or refunded invoices', () => {
    expect(
      registrationAmountDueMinor({
        invoiceStatus: 'cancelled',
        invoiceTotalMinor: 12500,
        registrationStatus: 'cancelled',
      }),
    ).toBe(0);
    expect(
      registrationAmountDueMinor({
        invoiceStatus: 'refunded',
        invoiceTotalMinor: 12500,
        registrationStatus: 'cancelled',
      }),
    ).toBe(0);
  });
});

describe('registrationAmountPaidMinor', () => {
  test('returns the invoice total when the invoice is paid', () => {
    expect(
      registrationAmountPaidMinor({
        invoiceStatus: 'paid',
        invoiceTotalMinor: 12500,
      }),
    ).toBe(12500);
  });

  test('returns null while payment is still outstanding', () => {
    expect(
      registrationAmountPaidMinor({
        invoiceStatus: 'awaiting_payment',
        invoiceTotalMinor: 12500,
      }),
    ).toBeNull();
  });
});

describe('registrationDisplayedPaymentAmounts', () => {
  test('uses settled activity so a sibling payment covers an unpaid invoice', () => {
    expect(
      registrationDisplayedPaymentAmounts({
        invoiceStatus: 'awaiting_payment',
        invoiceTotalMinor: 45800,
        registrationStatus: 'awaiting_payment',
        paidMinor: 45800,
      }),
    ).toEqual({ amountDueMinor: 0, amountPaidMinor: 45800 });
  });

  test('keeps a remaining balance when activity only covers part of the invoice', () => {
    expect(
      registrationDisplayedPaymentAmounts({
        invoiceStatus: 'awaiting_payment',
        invoiceTotalMinor: 45800,
        registrationStatus: 'awaiting_payment',
        paidMinor: 20800,
      }),
    ).toEqual({ amountDueMinor: 25000, amountPaidMinor: 20800 });
  });
});

describe('registrationEstimatedMaximumDueMinor', () => {
  test('returns the upper bound for deferred play-in/placement registrations (e.g. $0.00 - $125.00)', () => {
    expect(
      isDeferredRegistrationPaymentState({
        registrationStatus: 'awaiting_placement',
        paymentStatus: 'deferred',
      }),
    ).toBe(true);

    expect(
      registrationEstimatedMaximumDueMinor({
        registrationStatus: 'awaiting_placement',
        paymentStatus: 'deferred',
        amountDueMinor: 0,
        feePreviewEstimatedMaximumTotalDueMinor: 12500,
        paidMinor: 0,
      }),
    ).toBe(12500);
  });

  test('returns null once payment is settled, paid, or canceled', () => {
    expect(
      registrationEstimatedMaximumDueMinor({
        registrationStatus: 'awaiting_payment',
        paymentStatus: 'awaiting_payment',
        amountDueMinor: 12500,
        feePreviewEstimatedMaximumTotalDueMinor: 12500,
      }),
    ).toBeNull();

    expect(
      registrationEstimatedMaximumDueMinor({
        registrationStatus: 'confirmed',
        paymentStatus: 'paid',
        amountDueMinor: 0,
        feePreviewEstimatedMaximumTotalDueMinor: 12500,
      }),
    ).toBeNull();

    expect(
      registrationEstimatedMaximumDueMinor({
        registrationStatus: 'cancelled',
        paymentStatus: 'deferred',
        amountDueMinor: 0,
        feePreviewEstimatedMaximumTotalDueMinor: 12500,
      }),
    ).toBeNull();
  });

  test('subtracts already-paid amounts from the ceiling and never drops below amountDueMinor', () => {
    expect(
      registrationEstimatedMaximumDueMinor({
        registrationStatus: 'awaiting_placement',
        paymentStatus: 'deferred',
        amountDueMinor: 0,
        feePreviewEstimatedMaximumTotalDueMinor: 25000,
        paidMinor: 12500,
      }),
    ).toBe(12500);

    expect(
      registrationEstimatedMaximumDueMinor({
        registrationStatus: 'awaiting_staff_review',
        paymentStatus: 'deferred',
        amountDueMinor: 12500,
        feePreviewEstimatedMaximumTotalDueMinor: null,
      }),
    ).toBe(12500);
  });
});

describe('orderMetadataWasNotStartedByRegistrant', () => {
  test('recognizes pay-later and staff-triggered payment links', () => {
    expect(orderMetadataWasNotStartedByRegistrant({ payLater: true })).toBe(true);
    expect(orderMetadataWasNotStartedByRegistrant({ triggeredByStaffMemberId: 42 })).toBe(true);
    expect(orderMetadataWasNotStartedByRegistrant(JSON.stringify({ adjustedByStaffMemberId: 7 }))).toBe(true);
  });

  test('returns false for member-initiated checkout orders', () => {
    expect(orderMetadataWasNotStartedByRegistrant({ registrationId: 10, invoiceId: 5 })).toBe(false);
    expect(orderMetadataWasNotStartedByRegistrant(null)).toBe(false);
  });
});
