import { describe, expect, test } from 'bun:test';
import {
  computeDiscountedEligibleFeeMinor,
  computeDiscountedRegularMembershipFeeMinor,
} from './registrationMembershipFees';

const percentDiscounts = {
  student: { amountType: 'percent' as const, value: 50 },
  reciprocal: { amountType: 'percent' as const, value: 10 },
};

describe('discounted fees', () => {
  test('student and reciprocal discounts stack on an eligible league fee', () => {
    expect(
      computeDiscountedEligibleFeeMinor(30000, {
        studentDiscountClaimed: true,
        reciprocalDiscountClaimed: true,
        availableDiscounts: percentDiscounts,
      }),
    ).toBe(13500);
  });

  test('ineligible league fees stay at the list price', () => {
    expect(
      computeDiscountedEligibleFeeMinor(
        30000,
        {
          studentDiscountClaimed: true,
          reciprocalDiscountClaimed: false,
          availableDiscounts: percentDiscounts,
        },
        false,
      ),
    ).toBe(30000);
  });

  test('membership helper uses the same percentage discount math', () => {
    expect(
      computeDiscountedRegularMembershipFeeMinor({
        baseRegularMinor: 40000,
        studentDiscountClaimed: true,
        reciprocalDiscountClaimed: false,
        availableDiscounts: percentDiscounts,
      }),
    ).toBe(20000);
  });

  test('dollar discounts do not reduce league fees', () => {
    expect(
      computeDiscountedEligibleFeeMinor(30000, {
        studentDiscountClaimed: true,
        reciprocalDiscountClaimed: true,
        availableDiscounts: {
          student: { amountType: 'dollar', value: 50 },
          reciprocal: { amountType: 'dollar', value: 25 },
        },
      }),
    ).toBe(30000);
  });

  test('winter-only dollar discount is subtracted before a percentage discount', () => {
    expect(
      computeDiscountedRegularMembershipFeeMinor({
        baseRegularMinor: 40000,
        studentDiscountClaimed: true,
        reciprocalDiscountClaimed: false,
        winterOnlyDiscountApplies: true,
        availableDiscounts: {
          student: { amountType: 'percent', value: 10 },
          reciprocal: { amountType: 'percent', value: 0 },
          winterOnly: { amountType: 'dollar', value: 50 },
        },
      }),
    ).toBe(31500);
  });

  test('winter-only discount is omitted when it does not apply', () => {
    expect(
      computeDiscountedRegularMembershipFeeMinor({
        baseRegularMinor: 40000,
        studentDiscountClaimed: false,
        reciprocalDiscountClaimed: false,
        winterOnlyDiscountApplies: false,
        availableDiscounts: {
          student: { amountType: 'dollar', value: 0 },
          reciprocal: { amountType: 'dollar', value: 0 },
          winterOnly: { amountType: 'dollar', value: 50 },
        },
      }),
    ).toBe(40000);
  });

  test('dollar discounts still reduce membership fees', () => {
    expect(
      computeDiscountedRegularMembershipFeeMinor({
        baseRegularMinor: 40000,
        studentDiscountClaimed: true,
        reciprocalDiscountClaimed: false,
        availableDiscounts: {
          student: { amountType: 'dollar', value: 50 },
          reciprocal: { amountType: 'percent', value: 10 },
        },
      }),
    ).toBe(35000);
  });
});
