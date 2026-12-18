import { useCallback, useEffect, useId, useState } from 'react';
import AppStateCard from '../../components/AppStateCard';
import Button from '../../components/Button';
import ChoiceInput from '../../components/ChoiceInput';
import FormField from '../../components/FormField';
import InlineStateMessage from '../../components/InlineStateMessage';
import MemberAutocomplete from '../../components/MemberAutocomplete';
import Modal from '../../components/Modal';
import DataTable from '../../components/table/DataTable';
import { useAlert } from '../../contexts/AlertContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import api, { getApiErrorMessage } from '../../utils/api';

type EntryTeamStatus = 'pending' | 'guaranteed' | 'playdown' | 'entered' | 'not_entered' | 'withdrawn';

type EntryTeamMemberRow = {
  id: number;
  memberId: number | null;
  memberName: string | null;
  pendingName: string | null;
  priorityRank: number | null;
  registered: boolean;
};

type EntryTeamRow = {
  id: number;
  name: string | null;
  status: EntryTeamStatus;
  notes: string | null;
  members: EntryTeamMemberRow[];
};

type LeagueEntryReport = {
  league: {
    id: number;
    name: string;
    isPlayInBased: boolean;
    capacityValue: number;
    capacityType: string;
    playInSpotCount: number;
    autoEntryCount: number;
    teamSize: number;
  };
  teams: EntryTeamRow[];
  canManage: boolean;
};

const TEAM_STATUS_LABELS: Record<EntryTeamStatus, string> = {
  pending: 'Pending',
  guaranteed: 'Pending',
  playdown: 'In play-in',
  entered: 'On roster',
  not_entered: 'Not entered',
  withdrawn: 'Withdrawn',
};

function teamStatusBadgeClasses(status: EntryTeamStatus): string {
  if (status === 'entered') {
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200';
  }
  if (status === 'playdown') {
    return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200';
  }
  if (status === 'withdrawn' || status === 'not_entered') {
    return 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300';
  }
  return 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200';
}

type TeamEditorMemberRow = {
  key: string;
  memberId: number | '';
  pendingName: string;
};

type TeamEditorState = {
  teamId: number | null;
  name: string;
  notes: string;
  members: TeamEditorMemberRow[];
};

function emptyTeamEditorMember(index: number): TeamEditorMemberRow {
  return { key: `new-${index}-${Date.now()}`, memberId: '', pendingName: '' };
}

export default function LeaguePlayInEntryTab({ leagueId }: { leagueId: number }) {
  const { showAlert } = useAlert();
  const { confirm } = useConfirm();
  const teamNameInputId = useId();
  const teamNotesInputId = useId();
  const linkMemberInputId = useId();

  const [report, setReport] = useState<LeagueEntryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [teamEditor, setTeamEditor] = useState<TeamEditorState | null>(null);
  const [teamSaving, setTeamSaving] = useState(false);

  const [linkTarget, setLinkTarget] = useState<{ team: EntryTeamRow; pendingRowId: number } | null>(null);
  const [linkMemberId, setLinkMemberId] = useState<number | ''>('');
  const [linkSaving, setLinkSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await api.get<LeagueEntryReport>(`/leagues/${leagueId}/entry/report`);
      setReport(response.data);
      setError(null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load play-in entry data.'));
    } finally {
      setLoading(false);
    }
  }, [leagueId]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  const canManage = report?.canManage ?? false;
  const teamSize = report?.league.teamSize ?? 4;

  function teamDisplayName(team: EntryTeamRow): string {
    if (team.name) return team.name;
    const first = team.members.find((member) => member.memberName || member.pendingName);
    const anchor = first?.memberName ?? first?.pendingName;
    return anchor ? `Team ${anchor}` : `Team #${team.id}`;
  }

  function openTeamEditor(team: EntryTeamRow | null) {
    if (team) {
      setTeamEditor({
        teamId: team.id,
        name: team.name ?? '',
        notes: team.notes ?? '',
        members: team.members.map((member) => ({
          key: `existing-${member.id}`,
          memberId: member.memberId ?? '',
          pendingName: member.pendingName ?? '',
        })),
      });
      return;
    }
    setTeamEditor({
      teamId: null,
      name: '',
      notes: '',
      members: [emptyTeamEditorMember(0)],
    });
  }

  async function saveTeamEditor() {
    if (!teamEditor) return;
    const members = teamEditor.members
      .filter((member) => member.memberId !== '' || member.pendingName.trim())
      .map((member) => ({
        memberId: member.memberId === '' ? null : member.memberId,
        pendingName: member.memberId === '' ? member.pendingName.trim() || null : null,
      }));
    if (members.length === 0) {
      showAlert('Add at least one teammate before saving.', 'warning');
      return;
    }
    setTeamSaving(true);
    try {
      if (teamEditor.teamId == null) {
        await api.post(`/leagues/${leagueId}/entry/teams`, {
          name: teamEditor.name.trim() || null,
          notes: teamEditor.notes.trim() || null,
          members,
        });
        showAlert('Entry team created.', 'success');
      } else {
        await api.patch(`/leagues/${leagueId}/entry/teams/${teamEditor.teamId}`, {
          name: teamEditor.name.trim() || null,
          notes: teamEditor.notes.trim() || null,
          members,
        });
        showAlert('Entry team updated.', 'success');
      }
      setTeamEditor(null);
      await load();
    } catch (err) {
      showAlert(getApiErrorMessage(err, 'Unable to save entry team.'), 'error');
    } finally {
      setTeamSaving(false);
    }
  }

  async function setTeamStatus(team: EntryTeamRow, status: 'pending' | 'playdown' | 'withdrawn') {
    if (status === 'withdrawn') {
      const ok = await confirm({
        title: 'Withdraw team?',
        message: `Remove ${teamDisplayName(team)} from ${report?.league.name ?? 'this league'}? All players on this team will be dropped from this league.`,
        confirmText: 'Withdraw',
        cancelText: 'Cancel',
        variant: 'danger',
      });
      if (!ok) return;
    }
    try {
      await api.patch(`/leagues/${leagueId}/entry/teams/${team.id}`, { status });
      const feedback =
        status === 'withdrawn'
          ? 'Team withdrawn.'
          : status === 'playdown'
            ? 'Team added to play-in.'
            : 'Team reinstated.';
      showAlert(feedback, 'success');
      await load();
    } catch (err) {
      showAlert(getApiErrorMessage(err, 'Unable to update team status.'), 'error');
    }
  }

  async function addToRoster(team: EntryTeamRow) {
    const ok = await confirm({
      title: 'Add team to roster?',
      message: `Add ${teamDisplayName(team)} to the ${report?.league.name ?? 'league'} roster? Registered members are placed on the league roster, added as a team on the Teams tab, and deferred payments are requested.`,
      confirmText: 'Add to roster',
      cancelText: 'Cancel',
      variant: 'info',
    });
    if (!ok) return;
    try {
      const response = await api.post<{
        rosterPlacements: number;
        leagueTeamId: number | null;
        paymentResults: Array<{ registrationId: number; outcome: string; error?: string }>;
      }>(`/leagues/${leagueId}/entry/teams/${team.id}/outcome`, { outcome: 'entered' });
      const paymentErrors = response.data.paymentResults.filter((result) => result.outcome === 'error');
      const teamPart =
        response.data.leagueTeamId != null
          ? ' A league team was created on the Teams tab.'
          : ' No league team was created (no eligible registered members available to assign).';
      showAlert(
        `Team added to roster. ${response.data.rosterPlacements} member(s) placed on the roster.${teamPart}${
          paymentErrors.length > 0
            ? ` ${paymentErrors.length} payment request(s) failed and need follow-up.`
            : ''
        }`,
        paymentErrors.length > 0 ? 'warning' : 'success',
      );
      await load();
    } catch (err) {
      showAlert(getApiErrorMessage(err, 'Unable to add team to roster.'), 'error');
    }
  }

  async function saveLinkMember() {
    if (!linkTarget || linkMemberId === '') return;
    setLinkSaving(true);
    try {
      await api.post(`/leagues/${leagueId}/entry/teams/${linkTarget.team.id}/link-member`, {
        teamMemberId: linkTarget.pendingRowId,
        memberId: linkMemberId,
      });
      showAlert('Teammate linked to member account.', 'success');
      setLinkTarget(null);
      setLinkMemberId('');
      await load();
    } catch (err) {
      showAlert(getApiErrorMessage(err, 'Unable to link the teammate.'), 'error');
    } finally {
      setLinkSaving(false);
    }
  }

  if (loading) {
    return <AppStateCard title="Loading play-in entry data..." />;
  }
  if (error || !report) {
    return <AppStateCard title="Unable to load play-in entry data" description={error ?? undefined} />;
  }

  return (
    <div className="space-y-6">
      <div className="app-card space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="app-section-title">Entry teams</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Entered teams for {report.league.name}. Add teams directly to the roster, move them to the play-in, or
              withdraw them. Teams in the play-in can be added to the roster later.
            </p>
          </div>
          {canManage ? (
            <Button type="button" onClick={() => openTeamEditor(null)}>
              Add team
            </Button>
          ) : null}
        </div>

        <DataTable
          rows={report.teams}
          rowKey={(row) => row.id}
          emptyState={
            <InlineStateMessage
              title="No entry teams yet"
              description="Teams appear here as members register, or staff can add them manually."
            />
          }
          columns={[
            {
              id: 'team',
              header: 'Team',
              renderCell: (row) => (
                <div className="space-y-1">
                  <p className="font-medium text-gray-900 dark:text-gray-100">{teamDisplayName(row)}</p>
                  <ul className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
                    {row.members.map((member) => (
                      <li key={member.id} className="flex flex-wrap items-center gap-1.5">
                        <span>{member.memberName ?? member.pendingName}</span>
                        {member.pendingName ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                            Pending member
                          </span>
                        ) : null}
                        {member.registered ? (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
                            Registered
                          </span>
                        ) : (
                          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-300">
                            Not registered
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {row.notes ? <p className="text-xs text-gray-500 dark:text-gray-400">Note: {row.notes}</p> : null}
                </div>
              ),
            },
            {
              id: 'status',
              header: 'Status',
              renderCell: (row) => (
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${teamStatusBadgeClasses(row.status)}`}
                >
                  {TEAM_STATUS_LABELS[row.status]}
                </span>
              ),
            },
          ]}
          actions={
            canManage
              ? {
                  widthClassName: 'w-80',
                  renderActions: (row) => (
                    <div className="flex flex-wrap justify-end gap-2">
                      {row.status === 'pending' || row.status === 'playdown' ? (
                        <Button type="button" onClick={() => void addToRoster(row)}>
                          Add to roster
                        </Button>
                      ) : null}
                      {row.status === 'pending' ? (
                        <Button type="button" variant="secondary" onClick={() => void setTeamStatus(row, 'playdown')}>
                          Add to play-in
                        </Button>
                      ) : null}
                      {row.members.some((member) => member.pendingName) ? (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            const pendingRow = row.members.find((member) => member.pendingName);
                            if (pendingRow) {
                              setLinkTarget({ team: row, pendingRowId: pendingRow.id });
                              setLinkMemberId('');
                            }
                          }}
                        >
                          Link member
                        </Button>
                      ) : null}
                      <Button type="button" variant="secondary" onClick={() => openTeamEditor(row)}>
                        Edit
                      </Button>
                      {row.status === 'withdrawn' || row.status === 'not_entered' ? (
                        <Button type="button" variant="secondary" onClick={() => void setTeamStatus(row, 'pending')}>
                          Reinstate
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline-danger"
                          onClick={() => void setTeamStatus(row, 'withdrawn')}
                        >
                          Withdraw
                        </Button>
                      )}
                    </div>
                  ),
                }
              : undefined
          }
        />
      </div>

      <Modal
        isOpen={teamEditor != null}
        onClose={() => setTeamEditor(null)}
        title={teamEditor?.teamId == null ? 'Add entry team' : 'Edit entry team'}
        size="lg"
        contentOverflow="visible"
        verticalAlign="start"
      >
        {teamEditor ? (
          <div className="space-y-4">
            <FormField label="Team name" htmlFor={teamNameInputId} optional>
              <input
                id={teamNameInputId}
                type="text"
                className="app-input"
                value={teamEditor.name}
                onChange={(event) =>
                  setTeamEditor((prev) => (prev ? { ...prev, name: event.target.value } : prev))
                }
              />
            </FormField>
            <div role="group" aria-label="Team members" className="space-y-3">
              <p className="app-label">Team members (up to {teamSize})</p>
              {teamEditor.members.map((memberRow, index) => (
                <div key={memberRow.key} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                  <FormField label={`Member ${index + 1}`} htmlFor={`${teamNameInputId}-member-${index}`}>
                    <MemberAutocomplete
                      inputId={`${teamNameInputId}-member-${index}`}
                      value={memberRow.memberId}
                      onChange={(next) =>
                        setTeamEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                members: prev.members.map((item) =>
                                  item.key === memberRow.key ? { ...item, memberId: next, pendingName: '' } : item,
                                ),
                              }
                            : prev,
                        )
                      }
                    />
                  </FormField>
                  <FormField
                    label="Or name (not yet a member)"
                    htmlFor={`${teamNameInputId}-pending-${index}`}
                  >
                    <input
                      id={`${teamNameInputId}-pending-${index}`}
                      type="text"
                      className="app-input"
                      value={memberRow.pendingName}
                      disabled={memberRow.memberId !== ''}
                      onChange={(event) =>
                        setTeamEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                members: prev.members.map((item) =>
                                  item.key === memberRow.key ? { ...item, pendingName: event.target.value } : item,
                                ),
                              }
                            : prev,
                        )
                      }
                    />
                  </FormField>
                  <div className="flex items-end pb-1">
                    <Button
                      type="button"
                      variant="outline-danger"
                      onClick={() =>
                        setTeamEditor((prev) =>
                          prev
                            ? { ...prev, members: prev.members.filter((item) => item.key !== memberRow.key) }
                            : prev,
                        )
                      }
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
              {teamEditor.members.length < teamSize ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    setTeamEditor((prev) =>
                      prev ? { ...prev, members: [...prev.members, emptyTeamEditorMember(prev.members.length)] } : prev,
                    )
                  }
                >
                  Add teammate
                </Button>
              ) : null}
            </div>
            <FormField label="Notes" htmlFor={teamNotesInputId} optional helperText="Audit note for team changes.">
              <textarea
                id={teamNotesInputId}
                className="app-input min-h-20"
                value={teamEditor.notes}
                onChange={(event) =>
                  setTeamEditor((prev) => (prev ? { ...prev, notes: event.target.value } : prev))
                }
              />
            </FormField>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setTeamEditor(null)}>
                Cancel
              </Button>
              <Button type="button" disabled={teamSaving} onClick={() => void saveTeamEditor()}>
                {teamEditor.teamId == null ? 'Create team' : 'Save team'}
              </Button>
            </div>
          </div>
        ) : (
          <div />
        )}
      </Modal>

      <Modal
        isOpen={linkTarget != null}
        onClose={() => setLinkTarget(null)}
        title="Link teammate to member account"
        contentOverflow="visible"
      >
        {linkTarget ? (
          <div className="space-y-4">
            {(() => {
              const pendingRows = linkTarget.team.members.filter((member) => member.pendingName);
              const selectedPending =
                pendingRows.find((member) => member.id === linkTarget.pendingRowId) ?? pendingRows[0];
              return (
                <>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Link <span className="font-medium">{selectedPending?.pendingName}</span> on{' '}
                    {teamDisplayName(linkTarget.team)} to their member account.
                  </p>
                  {pendingRows.length > 1 ? (
                    <FormField label="Teammate to link" htmlFor={`${linkMemberInputId}-pending`} required>
                      <ChoiceInput<number>
                        inputId={`${linkMemberInputId}-pending`}
                        value={linkTarget.pendingRowId}
                        onChange={(next) => {
                          if (typeof next !== 'number') return;
                          setLinkTarget((prev) => (prev ? { ...prev, pendingRowId: next } : prev));
                        }}
                        options={pendingRows.map((member) => ({
                          value: member.id,
                          label: member.pendingName ?? `Teammate #${member.id}`,
                        }))}
                        listboxLabel="Teammate to link"
                      />
                    </FormField>
                  ) : null}
                </>
              );
            })()}
            <FormField label="Member" htmlFor={linkMemberInputId} required>
              <MemberAutocomplete inputId={linkMemberInputId} value={linkMemberId} onChange={setLinkMemberId} />
            </FormField>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setLinkTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={linkSaving || linkMemberId === ''}
                onClick={() => void saveLinkMember()}
              >
                Link member
              </Button>
            </div>
          </div>
        ) : (
          <div />
        )}
      </Modal>
    </div>
  );
}
