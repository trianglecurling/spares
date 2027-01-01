/**
 * After priority registration, keep only actual league members on the roster.
 * Guaranteed fallbacks stay held off the roster. Last-session temporary fills
 * leave the roster and join the league waitlist.
 *
 * Usage:
 *   bun run src/scripts/repair-priority-rosters.ts --session "Winter 2027"
 *   bun run src/scripts/repair-priority-rosters.ts --session "Winter 2027" --apply
 *
 * Dry-run is the default. Pass --apply to write.
 */

import { applyPriorityRosterRepair, planPriorityRosterRepair } from '../registration/priorityRosterRepair.js';
import { findSessionByName } from '../registration/rosterRebuild/rosterRebuildSnapshot.js';

function argvFlag(name: string): boolean {
  return process.argv.includes(name);
}

function argvValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

const sessionName = argvValue('--session');
if (!sessionName) {
  console.error('Usage: bun run src/scripts/repair-priority-rosters.ts --session "Winter 2027" [--apply]');
  process.exit(1);
}

const session = await findSessionByName(sessionName);
const apply = argvFlag('--apply');
const plan = apply ? await applyPriorityRosterRepair(session.id) : await planPriorityRosterRepair(session.id);

console.log(apply ? 'Applied priority roster repair' : 'Dry-run priority roster repair');
console.log(`Session ${session.name} (${session.id})`);
console.log(`Fallback roster removals: ${plan.fallbackRemovals.length}`);
for (const row of plan.fallbackRemovals) {
  console.log(`  fallback ${row.leagueName} member ${row.memberId}`);
}
console.log(`Temporary-fill roster removals: ${plan.temporaryFillRemovals.length}`);
for (const row of plan.temporaryFillRemovals) {
  console.log(`  temp fill ${row.leagueName} member ${row.memberId} (${row.placementType})`);
}
console.log(`Waitlist spots to ensure: ${plan.waitlistAdds.length}`);
for (const row of plan.waitlistAdds) {
  console.log(`  waitlist ${row.leagueName} member ${row.memberId} registration ${row.registrationId}`);
}
