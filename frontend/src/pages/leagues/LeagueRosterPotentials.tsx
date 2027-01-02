import InlineStateMessage from '../../components/InlineStateMessage';
import MemberEmail from '../../components/MemberEmail';
import {
  formatPriorityOrdinal,
  type LeaguePriorityGuaranteeLabel,
} from '../../components/registration/leaguePriorityShared';
import { RosterGuaranteeChip } from './RosterGuaranteeChip';
import {
  formatRosterClubTenure,
  formatRosterPreviousLeagues,
  formatRosterYears,
  type RosterClubTenure,
} from './leagueRosterExport';

export type LeagueRosterPotentialMember = {
  memberId: number;
  name: string;
  email: string | null;
  parentEmail?: string | null;
  guaranteeLabel: LeaguePriorityGuaranteeLabel | null;
  priorityRank: number | null;
  inTuesdayPlayIn: boolean;
  waitlistPosition: number | null;
  totalExperienceYears: number | null;
  clubTenure: RosterClubTenure | null;
  previousSessionName: string | null;
  previousSessionLeagues: string[];
};

export type LeagueRosterPotentials = {
  guaranteedFallbacks: LeagueRosterPotentialMember[];
  waitlistCandidates: LeagueRosterPotentialMember[];
  thirdOrHigherChoices: LeagueRosterPotentialMember[];
};

type LeagueChipShape = {
  isPlayInBased?: boolean;
  leagueType?: 'standard' | 'bring_your_own_team';
  format?: 'teams' | 'doubles' | 'instructional';
};

type PotentialsChipMode = 'guarantee' | 'waitlist' | 'choice-rank';

function TuesdayPlayInChip() {
  return (
    <span
      className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-100"
      title="On a Tuesday League play-in team"
    >
      Tuesday play-in
    </span>
  );
}

function ChoiceRankChip({ priorityRank }: { priorityRank: number | null }) {
  if (priorityRank == null || priorityRank < 1) return null;
  return (
    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-900 dark:bg-sky-900/30 dark:text-sky-200">
      {formatPriorityOrdinal(priorityRank)} choice
    </span>
  );
}

function WaitlistPositionChip({ waitlistPosition }: { waitlistPosition: number | null }) {
  if (waitlistPosition == null || waitlistPosition < 1) return null;
  return (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
      Waitlist {waitlistPosition}
    </span>
  );
}

function PotentialsTable({
  members,
  league,
  previousSessionLeaguesHeader,
  showTuesdayPlayInChip,
  chipMode,
}: {
  members: LeagueRosterPotentialMember[];
  league: LeagueChipShape | null;
  previousSessionLeaguesHeader: string;
  showTuesdayPlayInChip: boolean;
  chipMode: PotentialsChipMode;
}) {
  return (
    <div className="app-table-shell">
      <table className="app-table">
        <thead className="app-table-head">
          <tr>
            <th className="app-table-th">Name</th>
            <th className="app-table-th">Total years curled</th>
            <th className="app-table-th">Club tenure</th>
            <th className="app-table-th">{previousSessionLeaguesHeader}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
          {members.map((entry) => (
            <tr key={entry.memberId}>
              <td className="app-table-td">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-gray-800 dark:text-gray-200">
                  <span>{entry.name}</span>
                  {chipMode === 'guarantee' ? (
                    <RosterGuaranteeChip
                      guaranteeLabel={entry.guaranteeLabel}
                      priorityRank={entry.priorityRank}
                      league={league}
                    />
                  ) : null}
                  {chipMode === 'waitlist' ? (
                    <WaitlistPositionChip waitlistPosition={entry.waitlistPosition} />
                  ) : null}
                  {chipMode === 'choice-rank' ? <ChoiceRankChip priorityRank={entry.priorityRank} /> : null}
                  {showTuesdayPlayInChip && entry.inTuesdayPlayIn ? <TuesdayPlayInChip /> : null}
                </div>
                {entry.email ? (
                  <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    <MemberEmail email={entry.email} parentEmail={entry.parentEmail} />
                  </div>
                ) : null}
              </td>
              <td className="app-table-td">{formatRosterYears(entry.totalExperienceYears)}</td>
              <td className="app-table-td">{formatRosterClubTenure(entry.clubTenure)}</td>
              <td className="app-table-td">{formatRosterPreviousLeagues(entry.previousSessionLeagues)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LeagueRosterPotentialsSection({
  potentials,
  league,
  previousSessionLeaguesHeader,
}: {
  potentials: LeagueRosterPotentials;
  league: LeagueChipShape | null;
  previousSessionLeaguesHeader: string;
}) {
  return (
    <div className="app-card space-y-4">
      <div>
        <h2 className="app-section-title">Potentials</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Members who may still join this league. Guaranteed fallbacks hold a seat if higher
          choices fail. The waitlist names still have room under the leagues they requested.
          Third or higher choices are filled later by availability, in club tenure order.
        </p>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">Guaranteed fallbacks</h3>
        {potentials.guaranteedFallbacks.length === 0 ? (
          <InlineStateMessage
            title="No guaranteed fallbacks"
            description="No registered members currently hold this league as a guaranteed fallback."
          />
        ) : (
          <PotentialsTable
            members={potentials.guaranteedFallbacks}
            league={league}
            previousSessionLeaguesHeader={previousSessionLeaguesHeader}
            showTuesdayPlayInChip
            chipMode="guarantee"
          />
        )}
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">Waitlist</h3>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            List of the top 10 names from the waitlist who aren't already rostered in up to 2 leagues.
          </p>
        </div>
        {potentials.waitlistCandidates.length === 0 ? (
          <InlineStateMessage
            title="No waitlist candidates"
            description="No waitlist members still have room under the leagues they requested."
          />
        ) : (
          <PotentialsTable
            members={potentials.waitlistCandidates}
            league={league}
            previousSessionLeaguesHeader={previousSessionLeaguesHeader}
            showTuesdayPlayInChip={false}
            chipMode="waitlist"
          />
        )}
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">
          Third or higher league choice
        </h3>
        {potentials.thirdOrHigherChoices.length === 0 ? (
          <InlineStateMessage
            title="No third or higher choices"
            description="No registered members currently list this league as a third or higher choice."
          />
        ) : (
          <PotentialsTable
            members={potentials.thirdOrHigherChoices}
            league={league}
            previousSessionLeaguesHeader={previousSessionLeaguesHeader}
            showTuesdayPlayInChip={false}
            chipMode="choice-rank"
          />
        )}
      </div>
    </div>
  );
}
