/** A temporary sabbatical-fill seat is league experience, but it is not a return right. */
export function isPermanentRosterSeat(isTemporarySabbaticalFill: number | boolean | null | undefined): boolean {
  return Number(isTemporarySabbaticalFill) !== 1 && isTemporarySabbaticalFill !== true;
}
