import { GuaranteeChip } from '../../components/registration/GuaranteeChip';
import {
  shouldShowRosterGuaranteeChip,
  type LeaguePriorityGuaranteeLabel,
} from '../../components/registration/leaguePriorityShared';

type RosterGuaranteeChipLeague = {
  isPlayInBased?: boolean;
  leagueType?: 'standard' | 'bring_your_own_team';
  format?: 'teams' | 'doubles' | 'instructional';
};

export function RosterGuaranteeChip({
  guaranteeLabel,
  priorityRank,
  league,
}: {
  guaranteeLabel: LeaguePriorityGuaranteeLabel | null | undefined;
  priorityRank?: number | null;
  league?: RosterGuaranteeChipLeague | null;
}) {
  if (!shouldShowRosterGuaranteeChip(guaranteeLabel)) return null;

  return (
    <GuaranteeChip
      label={guaranteeLabel}
      priorityRank={priorityRank ?? null}
      league={league}
    />
  );
}
