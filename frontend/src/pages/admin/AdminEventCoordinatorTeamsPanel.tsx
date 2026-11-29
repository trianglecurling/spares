import { useCallback, useEffect, useMemo, useState } from 'react';
import AppStateCard from '../../components/AppStateCard';
import Button from '../../components/Button';
import ChoiceInput, { type ChoiceOption } from '../../components/ChoiceInput';
import SortableList from '../../components/dragDrop/SortableList';
import SortableRow from '../../components/dragDrop/SortableRow';
import FormField from '../../components/FormField';
import FormSection from '../../components/FormSection';
import InlineStateMessage from '../../components/InlineStateMessage';
import { useAlert } from '../../contexts/AlertContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import api, { formatApiError } from '../../utils/api';
import { rosterSlotsForFormat, slotLabel, type TournamentFormat } from '../../utils/tournamentDisplay';

type Registrant = {
  id: number;
  name: string;
  email: string;
  groupSize: number;
};

type TeamDraft = {
  clientKey: string;
  id: number | null;
  teamName: string;
  slots: Record<string, number | null>;
};

type TeamsResponse = {
  teams: Array<{
    id: number;
    teamName: string;
    sortOrder: number;
    slots: Array<{ slotCode: string; registrationId: number | null }>;
  }>;
  registrants: Registrant[];
};

type AdminEventCoordinatorTeamsPanelProps = {
  eventId: number;
  tournamentFormat: TournamentFormat;
};

const VACANT = 'vacant';

function emptySlots(format: TournamentFormat): Record<string, number | null> {
  return Object.fromEntries(rosterSlotsForFormat(format).map((slotCode) => [slotCode, null]));
}

function draftFromApi(
  format: TournamentFormat,
  team: TeamsResponse['teams'][number],
): TeamDraft {
  const slots = emptySlots(format);
  for (const slot of team.slots) {
    if (slot.slotCode in slots) slots[slot.slotCode] = slot.registrationId;
  }
  return {
    clientKey: `team-${team.id}`,
    id: team.id,
    teamName: team.teamName,
    slots,
  };
}

function fieldId(clientKey: string, suffix: string): string {
  return `coordinator-team-${clientKey.replace(/[^a-zA-Z0-9_-]/g, '-')}-${suffix}`;
}

export default function AdminEventCoordinatorTeamsPanel({
  eventId,
  tournamentFormat,
}: AdminEventCoordinatorTeamsPanelProps) {
  const { showAlert } = useAlert();
  const { confirm } = useConfirm();
  const slotCodes = rosterSlotsForFormat(tournamentFormat);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [registrants, setRegistrants] = useState<Registrant[]>([]);
  const [teams, setTeams] = useState<TeamDraft[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get<TeamsResponse>(`/events/${eventId}/coordinator-teams`);
      setRegistrants(res.data.registrants ?? []);
      setTeams((res.data.teams ?? []).map((team) => draftFromApi(tournamentFormat, team)));
    } catch (error) {
      setLoadError(formatApiError(error, 'Failed to load teams'));
    } finally {
      setLoading(false);
    }
  }, [eventId, tournamentFormat]);

  useEffect(() => {
    void load();
  }, [load]);

  const assignedIds = useMemo(() => {
    const ids = new Set<number>();
    for (const team of teams) {
      for (const registrationId of Object.values(team.slots)) {
        if (registrationId != null) ids.add(registrationId);
      }
    }
    return ids;
  }, [teams]);

  const unassigned = registrants.filter((registrant) => !assignedIds.has(registrant.id));

  const updateTeam = (clientKey: string, patch: (team: TeamDraft) => TeamDraft) => {
    setTeams((current) => current.map((team) => (team.clientKey === clientKey ? patch(team) : team)));
  };

  const addTeam = () => {
    const nextNumber = teams.length + 1;
    setTeams((current) => [
      ...current,
      {
        clientKey: `new-${crypto.randomUUID()}`,
        id: null,
        teamName: `Team ${nextNumber}`,
        slots: emptySlots(tournamentFormat),
      },
    ]);
  };

  const removeTeam = async (team: TeamDraft) => {
    const confirmed = await confirm({
      title: 'Remove team',
      message: `Remove ${team.teamName.trim() || 'this team'}? People on this team go back to unassigned. This is saved when you save teams.`,
      confirmText: 'Remove team',
      variant: 'danger',
    });
    if (!confirmed) return;
    setTeams((current) => current.filter((item) => item.clientKey !== team.clientKey));
  };

  const save = async () => {
    if (teams.some((team) => team.teamName.trim().length === 0)) {
      showAlert('Enter a name for each team.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await api.put<{ teams: TeamsResponse['teams'] }>(`/events/${eventId}/coordinator-teams`, {
        teams: teams.map((team) => ({
          id: team.id,
          teamName: team.teamName,
          slots: slotCodes.map((slotCode) => ({
            slotCode,
            registrationId: team.slots[slotCode] ?? null,
          })),
        })),
      });
      setTeams((res.data.teams ?? []).map((team) => draftFromApi(tournamentFormat, team)));
      showAlert('Teams saved', 'success');
    } catch (error) {
      showAlert(formatApiError(error, 'Failed to save teams'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const slotOptions = (team: TeamDraft, slotCode: string): ChoiceOption<string>[] => {
    const currentId = team.slots[slotCode] ?? null;
    const people = registrants.filter(
      (registrant) => registrant.id === currentId || !assignedIds.has(registrant.id),
    );
    return [
      { value: VACANT, label: 'Vacant' },
      ...people.map((registrant) => ({
        value: String(registrant.id),
        label: registrant.name,
        description: registrant.groupSize > 1 ? `${registrant.email} · group of ${registrant.groupSize}` : registrant.email,
      })),
    ];
  };

  return (
    <FormSection
      title="Teams"
      description="Build teams from confirmed registrants. Choose Vacant for an open spot. Canceling a registration clears that spot, and people are not placed on a team automatically."
      surface="panel"
    >
      {loading ? <InlineStateMessage title="Loading teams" description="Fetching registrants and lineups." /> : null}
      {!loading && loadError ? (
        <InlineStateMessage
          tone="error"
          title="Could not load teams"
          description={loadError}
          action={
            <Button type="button" variant="secondary" onClick={() => void load()}>
              Try again
            </Button>
          }
        />
      ) : null}
      {!loading && !loadError ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="secondary" onClick={addTeam} disabled={saving}>
              Add team
            </Button>
            <Button type="button" variant="primary" onClick={() => void save()} disabled={saving}>
              {saving ? 'Saving...' : 'Save teams'}
            </Button>
          </div>

          {registrants.length === 0 ? (
            <InlineStateMessage
              title="No confirmed registrants yet"
              description="You can still create teams and leave every spot vacant until people register."
            />
          ) : (
            <div>
              <h3 className="app-section-title">Unassigned registrants</h3>
              {unassigned.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                  Every confirmed registrant is on a team.
                </p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm text-gray-700 dark:text-gray-300">
                  {unassigned.map((registrant) => (
                    <li key={registrant.id}>
                      {registrant.name}
                      <span className="text-gray-500 dark:text-gray-400"> · {registrant.email}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {teams.length === 0 ? (
            <AppStateCard
              compact
              title="No teams yet"
              description="Add a team, then assign confirmed registrants or leave a spot vacant."
            />
          ) : (
            <SortableList
              items={teams}
              getId={(team) => team.clientKey}
              getItemLabel={(team) => team.teamName.trim() || 'Untitled team'}
              itemNoun="team"
              onReorder={(next) => setTeams(next)}
              renderOverlay={(team) => (
                <SortableRow isOverlay>
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-100">
                    {team.teamName.trim() || 'Untitled team'}
                  </p>
                </SortableRow>
              )}
              renderItem={({ item: team, dragHandle, isDragging, isOverlay }) => (
                <SortableRow isDragging={isDragging} isOverlay={isOverlay}>
                  <div className="flex items-start gap-3">
                    {dragHandle}
                    <div className="min-w-0 flex-1 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <FormField
                          label="Team name"
                          htmlFor={fieldId(team.clientKey, 'name')}
                          required
                          className="min-w-[16rem] flex-1"
                        >
                          <input
                            id={fieldId(team.clientKey, 'name')}
                            type="text"
                            required
                            value={team.teamName}
                            onChange={(event) => {
                              const teamName = event.target.value;
                              updateTeam(team.clientKey, (current) => ({ ...current, teamName }));
                            }}
                            className="app-input"
                          />
                        </FormField>
                        <Button
                          type="button"
                          variant="outline-danger"
                          aria-label={`Remove ${team.teamName.trim() || 'team'}`}
                          onClick={() => void removeTeam(team)}
                          disabled={saving}
                        >
                          Remove
                        </Button>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        {slotCodes.map((slotCode) => {
                          const inputId = fieldId(team.clientKey, slotCode);
                          const selected = team.slots[slotCode];
                          return (
                            <FormField key={slotCode} label={slotLabel(tournamentFormat, slotCode)} htmlFor={inputId}>
                              <ChoiceInput<string>
                                inputId={inputId}
                                options={slotOptions(team, slotCode)}
                                value={selected == null ? VACANT : String(selected)}
                                onChange={(next) => {
                                  const registrationId =
                                    next == null || next === VACANT || Array.isArray(next)
                                      ? null
                                      : Number.parseInt(next, 10);
                                  updateTeam(team.clientKey, (current) => ({
                                    ...current,
                                    slots: {
                                      ...current.slots,
                                      [slotCode]:
                                        registrationId != null && Number.isInteger(registrationId)
                                          ? registrationId
                                          : null,
                                    },
                                  }));
                                }}
                                listboxLabel={slotLabel(tournamentFormat, slotCode)}
                              />
                            </FormField>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </SortableRow>
              )}
            />
          )}
        </div>
      ) : null}
    </FormSection>
  );
}
