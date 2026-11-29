import { useEffect, useId, useState } from 'react';
import ChoiceInput from '../ChoiceInput';
import FormCheckbox from '../FormCheckbox';
import FormField from '../FormField';
import FormSection from '../FormSection';
import { useConfirm } from '../../contexts/ConfirmContext';
import type {
  PointSpielSettings,
  PoolStandingsSettings,
  ResolvedPoolStandingsSettings,
  TournamentDrawState,
  TournamentPhase,
} from '../../utils/tournamentDrawModel';
import { poolSettings } from '../../utils/tournamentDrawPhases';
import { applyDrawResultTypeChange, summarizeResultTypeChange } from '../../utils/tournamentResultType';

type UpdateDraw = (fn: (d: TournamentDrawState) => TournamentDrawState, opts?: { markDirty?: boolean }) => void;

type TournamentPoolPhaseSettingsProps = {
  draw: TournamentDrawState;
  phaseId: string;
  updateDraw: UpdateDraw;
};

function patchPhase(d: TournamentDrawState, phaseId: string, patch: Partial<TournamentPhase>): TournamentDrawState {
  return { ...d, phases: d.phases.map((p) => (p.id === phaseId ? { ...p, ...patch } : p)) };
}

function parseIntInRange(raw: string, min: number, max: number): number | null {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function storedResultType(draw: TournamentDrawState): 'pick' | 'score' | 'ends' {
  return draw.resultType === 'score' || draw.resultType === 'ends' || draw.resultType === 'pick'
    ? draw.resultType
    : 'pick';
}

export default function TournamentPoolPhaseSettings({
  draw,
  phaseId,
  updateDraw,
}: TournamentPoolPhaseSettingsProps) {
  const { confirm } = useConfirm();
  const phase = draw.phases.find((p) => p.id === phaseId);
  const settings = poolSettings(phase);
  if (!phase) return null;

  const setSettings = (patch: Partial<PoolStandingsSettings>) =>
    updateDraw((d) => {
      const current = poolSettings(d.phases.find((p) => p.id === phaseId));
      return patchPhase(d, phaseId, { standings: { ...current, ...patch } });
    });

  const setUsePointSpiel = async (on: boolean) => {
    if (!on) {
      setSettings({ usePointSpiel: false });
      return;
    }
    const stored = storedResultType(draw);
    if (stored !== 'ends') {
      const summary = summarizeResultTypeChange(draw, 'ends');
      if (summary.cleared > 0) {
        const ok = await confirm({
          title: 'Use end-by-end scoring?',
          message: `Point spiel standings are calculated from each end. Switching to end-by-end scoring clears ${summary.cleared} existing result${summary.cleared === 1 ? '' : 's'}.`,
          confirmText: 'Use end-by-end scoring',
          variant: 'warning',
        });
        if (!ok) return;
      }
      updateDraw((d) => {
        const next = applyDrawResultTypeChange(d, 'ends');
        const current = poolSettings(next.phases.find((p) => p.id === phaseId));
        return patchPhase(next, phaseId, { standings: { ...current, usePointSpiel: true } });
      });
      return;
    }
    setSettings({ usePointSpiel: true });
  };

  return (
    <StandingsSettingsSection
      settings={settings}
      onChange={setSettings}
      onUsePointSpiel={(on) => void setUsePointSpiel(on)}
    />
  );
}

function StandingsSettingsSection({
  settings,
  onChange,
  onUsePointSpiel,
}: {
  settings: ResolvedPoolStandingsSettings;
  onChange: (patch: Partial<PoolStandingsSettings>) => void;
  onUsePointSpiel: (on: boolean) => void;
}) {
  const pointsId = useId();
  const rankById = useId();
  const tiebreakId = useId();
  const winId = useId();
  const tieId = useId();
  const endId = useId();
  const scoreId = useId();
  const mercyId = useId();
  const setPointSpiel = (patch: Partial<PointSpielSettings>) =>
    onChange({ pointSpiel: { ...settings.pointSpiel, ...patch } });
  return (
    <FormSection title="Standings" surface="panel">
      <div className="space-y-4">
        <FormCheckbox
          label="Use point spiel format"
          checked={settings.usePointSpiel}
          onChange={onUsePointSpiel}
          helperText="Teams are ranked by event points from each game. The scorekeeper records every end so these points can be calculated."
        />
        {settings.usePointSpiel ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Win a game" htmlFor={winId}>
                <DecimalSettingInput
                  id={winId}
                  value={settings.pointSpiel.winPoints}
                  onCommit={(winPoints) => setPointSpiel({ winPoints })}
                />
              </FormField>
              <FormField label="Tie a game" htmlFor={tieId}>
                <DecimalSettingInput
                  id={tieId}
                  value={settings.pointSpiel.tiePoints}
                  onCommit={(tiePoints) => setPointSpiel({ tiePoints })}
                />
              </FormField>
              <FormField label="Win an end" htmlFor={endId}>
                <DecimalSettingInput
                  id={endId}
                  value={settings.pointSpiel.endWinPoints}
                  onCommit={(endWinPoints) => setPointSpiel({ endWinPoints })}
                />
              </FormField>
              <FormField label="Score a point" htmlFor={scoreId}>
                <DecimalSettingInput
                  id={scoreId}
                  value={settings.pointSpiel.scorePointPoints}
                  onCommit={(scorePointPoints) => setPointSpiel({ scorePointPoints })}
                />
              </FormField>
            </div>
            <FormField
              label="Mercy end"
              htmlFor={mercyId}
              helperText="End wins and points scored stop counting after this end. Leave blank to count every end. Winning or tying the game still uses the full score."
            >
              <MercyEndInput
                id={mercyId}
                value={settings.pointSpiel.mercyEnd}
                onCommit={(mercyEnd) => setPointSpiel({ mercyEnd })}
              />
            </FormField>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Points possible per game" htmlFor={pointsId} helperText="1 = win/loss, 2 = 2-1-0">
              <input
                id={pointsId}
                type="number"
                min={1}
                max={100}
                className="app-input w-full"
                value={settings.pointsPossiblePerGame}
                onChange={(e) => {
                  const n = parseIntInRange(e.target.value, 1, 100);
                  if (n != null) onChange({ pointsPossiblePerGame: n });
                }}
              />
            </FormField>
            <FormField label="Rank by" htmlFor={rankById}>
              <ChoiceInput<string>
                inputId={rankById}
                listboxLabel="Rank by"
                options={[
                  { value: 'points', label: 'Points' },
                  { value: 'percentage', label: 'Percentage of points possible' },
                ]}
                value={settings.rankBy}
                onChange={(v) => {
                  if (v === 'points' || v === 'percentage') onChange({ rankBy: v });
                }}
              />
            </FormField>
          </div>
        )}
        <FormCheckbox
          label="Head-to-head breaks two-way ties"
          checked={settings.headToHead}
          onChange={(headToHead) => onChange({ headToHead })}
        />
        <FormField label="Tiebreak name" htmlFor={tiebreakId} helperText="Entered per game and summed (e.g. LSD).">
          <input
            id={tiebreakId}
            className="app-input w-full"
            value={settings.tiebreakLabel}
            maxLength={40}
            onChange={(e) => onChange({ tiebreakLabel: e.target.value })}
            onBlur={(e) => {
              if (!e.target.value.trim()) onChange({ tiebreakLabel: 'Tiebreak' });
            }}
          />
        </FormField>
        <FormCheckbox
          label="Lower tiebreak is better"
          checked={settings.tiebreakLowerIsBetter}
          onChange={(tiebreakLowerIsBetter) => onChange({ tiebreakLowerIsBetter })}
        />
      </div>
    </FormSection>
  );
}

function DecimalSettingInput({
  id,
  value,
  onCommit,
}: {
  id: string;
  value: number;
  onCommit: (n: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((prev) => {
      const n = Number(prev);
      return Number.isFinite(n) && Math.round(n * 10000) / 10000 === value ? prev : String(value);
    });
  }, [value]);
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      step="any"
      min={0}
      max={1000}
      className="app-input w-full tabular-nums"
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        if (next.trim() === '') return;
        const n = Number(next);
        if (!Number.isFinite(n) || n < 0 || n > 1000) return;
        onCommit(Math.round(n * 10000) / 10000);
      }}
      onBlur={() => {
        if (text.trim() === '' || !Number.isFinite(Number(text))) setText(String(value));
      }}
    />
  );
}

function MercyEndInput({
  id,
  value,
  onCommit,
}: {
  id: string;
  value: number | null;
  onCommit: (n: number | null) => void;
}) {
  const [text, setText] = useState(value == null ? '' : String(value));
  useEffect(() => {
    setText((prev) => {
      if (value == null) return prev.trim() === '' ? prev : '';
      const n = Number.parseInt(prev, 10);
      return n === value ? prev : String(value);
    });
  }, [value]);
  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      step={1}
      min={1}
      max={24}
      className="app-input w-full tabular-nums"
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        if (next.trim() === '') {
          onCommit(null);
          return;
        }
        const n = Number.parseInt(next, 10);
        if (!Number.isFinite(n) || n < 1 || n > 24) return;
        onCommit(n);
      }}
      onBlur={() => {
        if (text.trim() === '') return;
        const n = Number.parseInt(text, 10);
        if (!Number.isFinite(n) || n < 1 || n > 24) setText(value == null ? '' : String(value));
      }}
    />
  );
}
