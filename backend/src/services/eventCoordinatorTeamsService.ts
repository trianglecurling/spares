import { and, asc, eq, inArray } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import {
  isBonspielCalendarType,
  normalizeTournamentFormat,
  parseCalendarTypeIds,
  type TournamentFormat,
} from './eventCalendarTypes.js';
import { EventServiceError } from './eventServiceError.js';

export type EventTeamManagement = 'registrant' | 'coordinator';

const FOURS_SLOTS = ['lead', 'second', 'third', 'fourth'] as const;
const DOUBLES_SLOTS = ['player1', 'player2'] as const;

export type CoordinatorTeamSlotDraft = {
  slotCode: string;
  registrationId: number | null;
};

export type CoordinatorTeamDraft = {
  id?: number | null;
  teamName: string;
  slots: CoordinatorTeamSlotDraft[];
};

export type NormalizedCoordinatorTeamDraft = {
  id: number | null;
  teamName: string;
  slots: Array<{ slotCode: string; registrationId: number | null }>;
};

export type CoordinatorTeamSlotRecord = {
  slotCode: string;
  registrationId: number | null;
  playerName: string | null;
  email: string | null;
};

export type CoordinatorTeamRecord = {
  id: number;
  eventId: number;
  teamName: string;
  sortOrder: number;
  slots: CoordinatorTeamSlotRecord[];
};

export type CoordinatorTeamRegistrant = {
  id: number;
  name: string;
  email: string;
  groupSize: number;
};

export function normalizeEventTeamManagement(value: unknown): EventTeamManagement | null {
  return value === 'coordinator' || value === 'registrant' ? value : null;
}

/** Bonspiel events default to registrant-managed teams. Other events store null. */
export function resolveEventTeamManagement(
  calendarTypeIds: readonly string[],
  requested: unknown,
): EventTeamManagement | null {
  if (!isBonspielCalendarType(calendarTypeIds)) return null;
  return requested === 'coordinator' ? 'coordinator' : 'registrant';
}

export function rosterSlotCodesForFormat(format: TournamentFormat): readonly string[] {
  return format === 'fours' ? FOURS_SLOTS : DOUBLES_SLOTS;
}

export function collectDrawRegistrationIds(drawJson: string | null | undefined): Set<number> {
  const ids = new Set<number>();
  if (drawJson == null || !drawJson.trim()) return ids;
  let parsed: unknown;
  try {
    parsed = JSON.parse(drawJson);
  } catch {
    return ids;
  }
  const walk = (node: unknown) => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node == null || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    if (
      record.sourceType === 'registration' &&
      typeof record.registrationId === 'number' &&
      Number.isInteger(record.registrationId) &&
      record.registrationId > 0
    ) {
      ids.add(record.registrationId);
    }
    for (const value of Object.values(record)) walk(value);
  };
  walk(parsed);
  return ids;
}

export function drawHasRegistrationSeeds(drawJson: string | null | undefined): boolean {
  return Boolean(drawJson && drawJson.includes('"sourceType":"registration"'));
}

export function validateCoordinatorTeamDrafts(
  format: TournamentFormat,
  drafts: CoordinatorTeamDraft[],
  confirmedRegistrationIds: Set<number>,
): NormalizedCoordinatorTeamDraft[] {
  const expectedSlots = rosterSlotCodesForFormat(format);
  const slotLabel = format === 'fours' ? 'lead, second, third, and fourth' : 'both players';
  const seenRegistrationIds = new Set<number>();
  const seenTeamIds = new Set<number>();

  return drafts.map((draft, index) => {
    const teamName = draft.teamName.trim();
    if (!teamName) {
      throw new EventServiceError(`Enter a name for team ${index + 1}`, 400);
    }
    if (teamName.length > 200) {
      throw new EventServiceError('Team names must be 200 characters or fewer', 400);
    }

    const id = draft.id == null ? null : draft.id;
    if (id != null) {
      if (!Number.isInteger(id) || id <= 0) {
        throw new EventServiceError('Invalid team id', 400);
      }
      if (seenTeamIds.has(id)) {
        throw new EventServiceError('Each team can only be saved once', 400);
      }
      seenTeamIds.add(id);
    }

    if (draft.slots.length !== expectedSlots.length) {
      throw new EventServiceError(`Each ${format} team needs ${slotLabel}`, 400);
    }

    const byCode = new Map<string, number | null>();
    for (const slot of draft.slots) {
      if (byCode.has(slot.slotCode)) {
        throw new EventServiceError(`Each ${format} team needs ${slotLabel}`, 400);
      }
      byCode.set(slot.slotCode, slot.registrationId);
    }

    const slots = expectedSlots.map((slotCode) => {
      if (!byCode.has(slotCode)) {
        throw new EventServiceError(`Each ${format} team needs ${slotLabel}`, 400);
      }
      const registrationId = byCode.get(slotCode) ?? null;
      if (registrationId == null) return { slotCode, registrationId: null };
      if (!Number.isInteger(registrationId) || registrationId <= 0) {
        throw new EventServiceError('Choose a confirmed registrant or Vacant for each spot', 400);
      }
      if (!confirmedRegistrationIds.has(registrationId)) {
        throw new EventServiceError('Choose a confirmed registrant or Vacant for each spot', 400);
      }
      if (seenRegistrationIds.has(registrationId)) {
        throw new EventServiceError('A registrant can only be on one team', 400);
      }
      seenRegistrationIds.add(registrationId);
      return { slotCode, registrationId };
    });

    return { id, teamName, slots };
  });
}

async function loadBonspielTeamContext(eventId: number): Promise<{
  format: TournamentFormat;
  teamManagement: EventTeamManagement | null;
  drawJson: string | null;
}> {
  const { db, schema } = getDrizzleDb();
  const [event] = await db
    .select({
      calendar_type_ids: schema.events.calendar_type_ids,
      tournament_format: schema.events.tournament_format,
      team_management: schema.events.team_management,
      tournament_draw_json: schema.events.tournament_draw_json,
    })
    .from(schema.events)
    .where(eq(schema.events.id, eventId))
    .limit(1);
  if (!event) throw new EventServiceError('Event not found', 404);
  if (!isBonspielCalendarType(parseCalendarTypeIds(event.calendar_type_ids))) {
    throw new EventServiceError('Coordinator teams are only available for bonspiel events', 400);
  }
  const format = normalizeTournamentFormat(event.tournament_format);
  if (!format) {
    throw new EventServiceError('Bonspiel event is missing fours/doubles format', 400);
  }
  return {
    format,
    teamManagement: normalizeEventTeamManagement(event.team_management),
    drawJson: event.tournament_draw_json,
  };
}

function assertCoordinatorManaged(teamManagement: EventTeamManagement | null): void {
  if (teamManagement !== 'coordinator') {
    throw new EventServiceError('Teams are managed by registrants for this event', 400);
  }
}

export async function countCoordinatorTeams(eventId: number): Promise<number> {
  const { db, schema } = getDrizzleDb();
  const rows = await db
    .select({ id: schema.eventCoordinatorTeams.id })
    .from(schema.eventCoordinatorTeams)
    .where(eq(schema.eventCoordinatorTeams.event_id, eventId));
  return rows.length;
}

export async function listConfirmedRegistrantIds(eventId: number): Promise<Set<number>> {
  const registrants = await listCoordinatorTeamRegistrants(eventId);
  return new Set(registrants.map((registrant) => registrant.id));
}

export async function listCoordinatorTeamRegistrants(eventId: number): Promise<CoordinatorTeamRegistrant[]> {
  const { db, schema } = getDrizzleDb();
  const rows = await db
    .select({
      id: schema.eventRegistrations.id,
      name: schema.eventRegistrations.contact_name,
      email: schema.eventRegistrations.contact_email,
      group_size: schema.eventRegistrations.group_size,
    })
    .from(schema.eventRegistrations)
    .where(
      and(
        eq(schema.eventRegistrations.event_id, eventId),
        eq(schema.eventRegistrations.status, 'confirmed'),
      ),
    )
    .orderBy(asc(schema.eventRegistrations.contact_name), asc(schema.eventRegistrations.id));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    groupSize: row.group_size ?? 1,
  }));
}

/**
 * Coordinator teams for an event. Spots whose registrant is no longer a confirmed
 * registration on this event are cleared so the lineup shows Vacant.
 */
export async function listCoordinatorTeamsForEvent(eventId: number): Promise<CoordinatorTeamRecord[]> {
  const { db, schema } = getDrizzleDb();
  const teams = await db
    .select({
      id: schema.eventCoordinatorTeams.id,
      event_id: schema.eventCoordinatorTeams.event_id,
      team_name: schema.eventCoordinatorTeams.team_name,
      sort_order: schema.eventCoordinatorTeams.sort_order,
    })
    .from(schema.eventCoordinatorTeams)
    .where(eq(schema.eventCoordinatorTeams.event_id, eventId))
    .orderBy(asc(schema.eventCoordinatorTeams.sort_order), asc(schema.eventCoordinatorTeams.id));

  if (teams.length === 0) return [];

  const teamIds = teams.map((team) => team.id);
  const slots = await db
    .select({
      id: schema.eventCoordinatorTeamSlots.id,
      team_id: schema.eventCoordinatorTeamSlots.team_id,
      slot_code: schema.eventCoordinatorTeamSlots.slot_code,
      registration_id: schema.eventCoordinatorTeamSlots.registration_id,
    })
    .from(schema.eventCoordinatorTeamSlots)
    .where(inArray(schema.eventCoordinatorTeamSlots.team_id, teamIds));

  const registrationIds = [
    ...new Set(slots.map((slot) => slot.registration_id).filter((id): id is number => id != null)),
  ];
  const registrations =
    registrationIds.length > 0
      ? await db
          .select({
            id: schema.eventRegistrations.id,
            event_id: schema.eventRegistrations.event_id,
            status: schema.eventRegistrations.status,
            contact_name: schema.eventRegistrations.contact_name,
            contact_email: schema.eventRegistrations.contact_email,
          })
          .from(schema.eventRegistrations)
          .where(inArray(schema.eventRegistrations.id, registrationIds))
      : [];
  const registrationById = new Map(registrations.map((registration) => [registration.id, registration]));

  const staleSlotIds: number[] = [];
  for (const slot of slots) {
    if (slot.registration_id == null) continue;
    const registration = registrationById.get(slot.registration_id);
    if (
      !registration ||
      registration.event_id !== eventId ||
      registration.status !== 'confirmed'
    ) {
      staleSlotIds.push(slot.id);
    }
  }
  if (staleSlotIds.length > 0) {
    await db
      .update(schema.eventCoordinatorTeamSlots)
      .set({ registration_id: null })
      .where(inArray(schema.eventCoordinatorTeamSlots.id, staleSlotIds));
  }
  const stale = new Set(staleSlotIds);

  const slotsByTeam = new Map<number, typeof slots>();
  for (const slot of slots) {
    const list = slotsByTeam.get(slot.team_id) ?? [];
    list.push(slot);
    slotsByTeam.set(slot.team_id, list);
  }

  return teams.map((team) => ({
    id: team.id,
    eventId: team.event_id,
    teamName: team.team_name,
    sortOrder: team.sort_order,
    slots: (slotsByTeam.get(team.id) ?? [])
      .slice()
      .sort((a, b) => a.slot_code.localeCompare(b.slot_code))
      .map((slot) => {
        if (slot.registration_id == null || stale.has(slot.id)) {
          return { slotCode: slot.slot_code, registrationId: null, playerName: null, email: null };
        }
        const registration = registrationById.get(slot.registration_id);
        return {
          slotCode: slot.slot_code,
          registrationId: slot.registration_id,
          playerName: registration?.contact_name ?? null,
          email: registration?.contact_email ?? null,
        };
      }),
  }));
}

export async function listCoordinatorTeamIds(eventId: number): Promise<number[]> {
  const teams = await listCoordinatorTeamsForEvent(eventId);
  return teams.map((team) => team.id);
}

/** Clear a lineup spot when its registrant leaves the event. Does not assign anyone else. */
export async function vacateCoordinatorTeamSlotForRegistration(registrationId: number): Promise<void> {
  const { db, schema } = getDrizzleDb();
  await db
    .update(schema.eventCoordinatorTeamSlots)
    .set({ registration_id: null })
    .where(eq(schema.eventCoordinatorTeamSlots.registration_id, registrationId));
}

export async function replaceCoordinatorTeams(
  eventId: number,
  drafts: CoordinatorTeamDraft[],
): Promise<CoordinatorTeamRecord[]> {
  const context = await loadBonspielTeamContext(eventId);
  assertCoordinatorManaged(context.teamManagement);
  const confirmedIds = await listConfirmedRegistrantIds(eventId);
  const normalized = validateCoordinatorTeamDrafts(context.format, drafts, confirmedIds);

  const { db, schema } = getDrizzleDb();
  const existing = await db
    .select({ id: schema.eventCoordinatorTeams.id })
    .from(schema.eventCoordinatorTeams)
    .where(eq(schema.eventCoordinatorTeams.event_id, eventId));
  const existingIds = new Set(existing.map((row) => row.id));

  for (const team of normalized) {
    if (team.id != null && !existingIds.has(team.id)) {
      throw new EventServiceError('Team not found', 404);
    }
  }

  const keptIds = new Set(normalized.map((team) => team.id).filter((id): id is number => id != null));
  const removedIds = [...existingIds].filter((id) => !keptIds.has(id));
  if (removedIds.length > 0) {
    const seeded = collectDrawRegistrationIds(context.drawJson);
    const blocked = removedIds.filter((id) => seeded.has(id));
    if (blocked.length > 0) {
      throw new EventServiceError(
        'Remove this team from the tournament draw before deleting it',
        409,
      );
    }
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    if (removedIds.length > 0) {
      await tx
        .delete(schema.eventCoordinatorTeams)
        .where(inArray(schema.eventCoordinatorTeams.id, removedIds));
    }

    const keptTeamIds = normalized.map((team) => team.id).filter((id): id is number => id != null);
    if (keptTeamIds.length > 0) {
      await tx
        .delete(schema.eventCoordinatorTeamSlots)
        .where(inArray(schema.eventCoordinatorTeamSlots.team_id, keptTeamIds));
    }

    for (const [index, team] of normalized.entries()) {
      let teamId = team.id;
      if (teamId == null) {
        const [created] = await tx
          .insert(schema.eventCoordinatorTeams)
          .values({
            event_id: eventId,
            team_name: team.teamName,
            sort_order: index,
            updated_at: now as never,
          })
          .returning({ id: schema.eventCoordinatorTeams.id });
        teamId = created.id;
      } else {
        await tx
          .update(schema.eventCoordinatorTeams)
          .set({
            team_name: team.teamName,
            sort_order: index,
            updated_at: now as never,
          })
          .where(eq(schema.eventCoordinatorTeams.id, teamId));
      }

      await tx.insert(schema.eventCoordinatorTeamSlots).values(
        team.slots.map((slot) => ({
          team_id: teamId!,
          slot_code: slot.slotCode,
          registration_id: slot.registrationId,
        })),
      );
    }
  });

  return listCoordinatorTeamsForEvent(eventId);
}
