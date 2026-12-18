import { useEffect, useId, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { AppPage, AppPageHeader } from '../../components/AppPage';
import AppPageControlsRow from '../../components/AppPageControlsRow';
import AppStateCard from '../../components/AppStateCard';
import BackButton from '../../components/BackButton';
import Button from '../../components/Button';
import ChoiceInput, { type ChoiceOption } from '../../components/ChoiceInput';
import FormField from '../../components/FormField';
import DataTable from '../../components/table/DataTable';
import type { DataTableColumn } from '../../components/table/tableTypes';
import useTableQueryState from '../../hooks/useTableQueryState';
import api, { getApiErrorMessage } from '../../utils/api';
import { formatClubDateTime } from '../../utils/clubTime';

const PAGE_SIZE = 25;
const SORT_KEYS = ['createdAt'] as const;

/** Keep ids and labels aligned with backend `WAITLIST_AUDIT_EVENT_TYPES`. */
const EVENT_TYPES = [
  { id: 'join', label: 'Joined' },
  { id: 'reorder', label: 'Reordered' },
  { id: 'removed', label: 'Removed' },
  { id: 'offer', label: 'Offers' },
  { id: 'placed', label: 'Placed' },
  { id: 'skipped', label: 'Skipped' },
  { id: 'decline', label: 'Declines' },
  { id: 'priority', label: 'Priority changed' },
  { id: 'correction', label: 'Corrected' },
  { id: 'rollover', label: 'Rolled over' },
  { id: 'freeze', label: 'Frozen' },
] as const;

type EventTypeFilter = 'all' | (typeof EVENT_TYPES)[number]['id'];

type AuditHistoryEvent = {
  id: number;
  action: string;
  reason: string | null;
  created_at: string;
  summary: string | null;
  eventType: string;
  eventTypeLabel: string;
};

type AuditHistoryResponse = {
  waitlist: { id: number; name: string };
  items: AuditHistoryEvent[];
  total: number;
  page: number;
  pageSize: number;
};

function parseEventType(raw: string | null): EventTypeFilter {
  if (raw && EVENT_TYPES.some((type) => type.id === raw)) return raw as EventTypeFilter;
  return 'all';
}

function messageFromWaitlistError(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const details = error.response?.data?.details;
    if (details && typeof details === 'object') {
      const first = Object.values(details as Record<string, unknown>).find((value) => typeof value === 'string');
      if (typeof first === 'string' && first.trim()) return first.trim();
    }
  }
  return getApiErrorMessage(error, fallback);
}

export default function WaitlistAuditHistoryPage() {
  const { waitlistId } = useParams();
  const numericId = waitlistId ? Number(waitlistId) : NaN;
  const validId = Number.isInteger(numericId) && numericId > 0;
  const eventTypeId = useId();
  const { page, sort, filters, setPage, setSort, setFilter } = useTableQueryState<
    (typeof SORT_KEYS)[number],
    { eventType: EventTypeFilter }
  >({
    defaultSort: { key: 'createdAt', direction: 'desc' },
    sortKeys: SORT_KEYS,
    filterConfig: {
      eventType: {
        queryKey: 'type',
        defaultValue: 'all',
        parse: parseEventType,
      },
    },
  });
  const [waitlistName, setWaitlistName] = useState<string | null>(null);
  const [items, setItems] = useState<AuditHistoryEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(validId);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      setDenied(false);
      try {
        const response = await api.get<AuditHistoryResponse>(`/waitlists/${numericId}/audit-events`, {
          params: {
            page,
            pageSize: PAGE_SIZE,
            order: sort.direction,
            ...(filters.eventType !== 'all' ? { type: filters.eventType } : {}),
          },
        });
        if (cancelled) return;
        setWaitlistName(response.data.waitlist.name);
        setItems(response.data.items ?? []);
        setTotal(response.data.total ?? 0);
      } catch (err) {
        if (cancelled) return;
        setItems([]);
        setTotal(0);
        if (axios.isAxiosError(err) && err.response?.status === 403) {
          setDenied(true);
          return;
        }
        setError(messageFromWaitlistError(err, 'Unable to load audit history.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [filters.eventType, numericId, page, reloadToken, sort.direction, validId]);

  const eventTypeOptions: ChoiceOption<string>[] = useMemo(
    () => [{ value: 'all', label: 'All events' }, ...EVENT_TYPES.map((type) => ({ value: type.id, label: type.label }))],
    [],
  );

  const columns: Array<DataTableColumn<AuditHistoryEvent, (typeof SORT_KEYS)[number]>> = useMemo(
    () => [
      {
        id: 'when',
        header: 'When',
        sortable: true,
        sortKey: 'createdAt',
        defaultSortDirection: 'desc',
        cellClassName: 'whitespace-nowrap',
        renderCell: (row) => formatClubDateTime(row.created_at) || row.created_at,
      },
      {
        id: 'type',
        header: 'Event',
        cellClassName: 'whitespace-nowrap',
        renderCell: (row) => row.eventTypeLabel,
      },
      {
        id: 'summary',
        header: 'Summary',
        renderCell: (row) => row.summary ?? row.action.replace(/_/g, ' '),
      },
      {
        id: 'reason',
        header: 'Reason',
        renderCell: (row) => (row.reason && row.reason !== row.summary ? row.reason : ''),
      },
    ],
    [],
  );

  const backTarget = validId ? `/waitlists/${numericId}` : '/waitlists?tab=all';
  const backLabel = validId ? 'Back to waitlist' : 'All waitlists';
  const filtered = filters.eventType !== 'all';

  return (
    <AppPage>
      <AppPageHeader
        title="Audit history"
        description={
          waitlistName
            ? `Every recorded change for ${waitlistName}.`
            : 'Every recorded change for this waitlist.'
        }
        actions={<BackButton label={backLabel} to={backTarget} />}
      />
      {!validId ? (
        <AppStateCard title="Waitlist was not found" description="This waitlist link is not valid." />
      ) : (
        <>
          <AppPageControlsRow
            left={
              <FormField label="Event type" htmlFor={eventTypeId} className="w-full sm:w-64">
                <ChoiceInput
                  inputId={eventTypeId}
                  layout="popover"
                  value={filters.eventType}
                  onChange={(value) => {
                    const next = Array.isArray(value) ? value[0] : value;
                    setFilter('eventType', parseEventType(typeof next === 'string' ? next : null));
                  }}
                  options={eventTypeOptions}
                  inputClassName="app-input max-w-none"
                />
              </FormField>
            }
          />
          {loading ? (
            <AppStateCard title="Loading audit history" description="Gathering waitlist events." />
          ) : denied ? (
            <AppStateCard
              title="You cannot view this history"
              description="You do not have permission to view waitlist audit history."
            />
          ) : error ? (
            <AppStateCard
              title="Unable to load audit history"
              description={error}
              action={<Button onClick={() => setReloadToken((current) => current + 1)}>Try again</Button>}
            />
          ) : (
            <DataTable
              rows={items}
              rowKey={(row) => row.id}
              columns={columns}
              sort={sort}
              onSortChange={setSort}
              pagination={{
                page,
                pageSize: PAGE_SIZE,
                totalRecords: total,
                currentCount: items.length,
                onPageChange: setPage,
              }}
              emptyState={
                <AppStateCard
                  compact
                  title={filtered ? 'No matching events' : 'No audit events yet'}
                  description={
                    filtered
                      ? 'No audit events match this event type.'
                      : 'Changes to this waitlist will show up here.'
                  }
                />
              }
            />
          )}
        </>
      )}
    </AppPage>
  );
}
