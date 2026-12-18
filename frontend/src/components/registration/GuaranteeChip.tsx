import { Link } from 'react-router-dom';
import {
  guaranteeChipClassName,
  guaranteeChipLabel,
  rosterGuaranteeChipLabel,
  shouldShowGuaranteeChip,
  type LeaguePriorityGuaranteeLabel,
} from './leaguePriorityShared';

export const TUESDAY_LEAGUE_RULES_PATH = '/articles/tuesday-league-rules';

type GuaranteeChipLeague = {
  isPlayInBased?: boolean;
  leagueType?: 'standard' | 'bring_your_own_team';
  format?: 'teams' | 'doubles' | 'instructional';
};

export function GuaranteeChip({
  label,
  league,
  onExistingTeam,
  priorityRank,
  ariaDescribedBy,
  className,
}: {
  label: LeaguePriorityGuaranteeLabel | null | undefined;
  league?: GuaranteeChipLeague | null;
  onExistingTeam?: boolean;
  priorityRank?: number | null;
  ariaDescribedBy?: string;
  className?: string;
}) {
  if (!shouldShowGuaranteeChip(label)) return null;

  const chipClasses =
    className ?? `rounded-full px-2 py-0.5 text-xs font-medium ${guaranteeChipClassName(label)}`;

  if (label === 'play_in_rules_dependent') {
    return (
      <span className={chipClasses} aria-describedby={ariaDescribedBy}>
        Entry depends on{' '}
        <Link
          to={TUESDAY_LEAGUE_RULES_PATH}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:opacity-80"
        >
          Tuesday League Rules
        </Link>
      </span>
    );
  }

  const text =
    priorityRank !== undefined
      ? rosterGuaranteeChipLabel(label, priorityRank, league ?? undefined)
      : guaranteeChipLabel(label, league ?? undefined, { onExistingTeam });

  return (
    <span className={chipClasses} aria-describedby={ariaDescribedBy}>
      {text}
    </span>
  );
}
