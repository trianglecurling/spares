import { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { and, desc, eq, inArray, ne, notInArray, or, sql } from 'drizzle-orm';
import { getDrizzleDb } from '../db/drizzle-db.js';
import { validateLeagueTeamRoster } from './leagueTeamRosterValidation.js';
import { successResponseSchema } from '../api/schemas.js';
import {
  divisionCreateBodySchema,
  divisionListResponseSchema,
  divisionSchema,
  divisionUpdateBodySchema,
  managerAddBodySchema,
  managerAddResponseSchema,
  managerListResponseSchema,
  managerSearchResponseSchema,
  memberSearchResponseSchema,
  sabbaticalAddBodySchema,
  sabbaticalAddResponseSchema,
  sabbaticalListResponseSchema,
  sabbaticalRemoveBodySchema,
  rosterAddBodySchema,
  rosterAddResponseSchema,
  rosterBulkBodySchema,
  rosterBulkResponseSchema,
  rosterListResponseSchema,
  rosterSpotTypeBodySchema,
  rosterSpotTypeResponseSchema,
  declaredByotTeamListResponseSchema,
  rosterPotentialsResponseSchema,
  rosterSearchResponseSchema,
  rosterUnassignedResponseSchema,
  sheetCreateBodySchema,
  sheetListResponseSchema,
  sheetSchema,
  sheetUpdateBodySchema,
  teamCreateBodySchema,
  teamListResponseSchema,
  teamsPublishedBodySchema,
  teamsPublishedResponseSchema,
  teamResponseSchema,
  teamRosterResponseSchema,
  teamRosterUpdateBodySchema,
  teamUpdateBodySchema,
} from '../api/leagueSetupSchemas.js';
import type { ApiReply } from '../api/types.js';
import { memberContactEmails } from '../utils/memberParentEmail.js';
import {
  hasClubLeagueAdministratorAccess,
  hasLeagueAdministratorAccess,
  hasLeagueSetupAccess,
} from '../utils/leagueAccess.js';
import { DROP_IN_LEAGUE_NO_TEAMS_MESSAGE, leagueAllowsDropIns } from '../utils/leagueDropIn.js';
import { hasScope } from '../utils/rbac.js';
import {
  getMemberMembershipStatus,
  isMemberExpiredForAccess,
  memberHasActiveMembershipCondition,
  memberIsNotSocialCondition,
} from '../services/memberMembershipStatusService.js';
import {
  addLeagueSabbatical,
  listLeagueSabbaticals,
  removeLeagueSabbatical,
  SabbaticalStaffValidationError,
} from '../registration/sabbaticalStaffService.js';
import {
  emptyLeagueRosterManagerInsight,
  loadLeagueRosterManagerInsights,
} from './leagueRosterManagerInsights.js';
import { loadRosterRegistrationStatuses } from '../registration/rosterRegistrationStatusService.js';
import { deriveRosterPlacementSource } from '../registration/rosterPlacementSource.js';
import { removeMembersFromLeagueRoster } from '../registration/leagueRosterRemoval.js';
import { removeWaitlistEntriesForRosteredMembers } from '../registration/waitlistRosterExclusion.js';
import { nextRosterSpotTypeFields } from '../registration/rosterSpotType.js';
import type { LeagueRosterPlacementTypeSqlite } from '../db/drizzle-schema.js';
import type { Member } from '../types.js';
import { memberCanViewRosterPlacement } from '../utils/memberStaffAccess.js';
import {
  canViewLeaguePlacementDuringProcessing,
  isLeagueProcessingActive,
  LEAGUE_PROCESSING_HOLD_REASON,
} from '../registration/registrationLeagueProcessing.js';

async function forbidIfLeagueProcessingHidden(
  member: Member,
  leagueId: number,
  reply: FastifyReply,
): Promise<boolean> {
  if (!(await isLeagueProcessingActive())) return false;
  if (await canViewLeaguePlacementDuringProcessing(member, leagueId)) return false;
  reply.code(403).send({ error: LEAGUE_PROCESSING_HOLD_REASON });
  return true;
}

type DrizzleDb = ReturnType<typeof getDrizzleDb>['db'];
type DrizzleSchema = ReturnType<typeof getDrizzleDb>['schema'];
type DrizzleTx = Parameters<Parameters<DrizzleDb['transaction']>[0]>[0];
type SheetRow = DrizzleSchema['sheets']['$inferSelect'];
type DivisionRow = DrizzleSchema['leagueDivisions']['$inferSelect'];

/** YYYY-MM-DD for today (UTC date). Used for social-member and manager membership checks. */
function todayDateString(): string {
  return new Date().toISOString().split('T')[0];
}

/** Returns true if the member is expired (no active season membership). */
async function isMemberExpired(
  db: DrizzleDb,
  schema: DrizzleSchema,
  memberId: number,
  today?: string
): Promise<boolean> {
  const todayStr = today ?? todayDateString();
  const rows = await db
    .select({
      lifetime_member: schema.members.lifetime_member,
      is_server_admin: schema.members.is_server_admin,
    })
    .from(schema.members)
    .where(eq(schema.members.id, memberId))
    .limit(1);
  if (rows.length === 0) return false;
  const row = rows[0];
  const status = await getMemberMembershipStatus(memberId, {
    isLifetimeMember: (row.lifetime_member ?? 0) === 1,
    today: todayStr,
  });
  return isMemberExpiredForAccess(
    {
      lifetime_member: row.lifetime_member,
      is_server_admin: row.is_server_admin,
    } as Member,
    status
  );
}

const SHEET_STONE_COLOR_PRESETS = ['red', 'yellow', 'dark_blue', 'blue', 'green'] as const;
const sheetStoneColorHexRegex = /^#[0-9a-fA-F]{6}$/;
const sheetStoneColorSchema = z
  .string()
  .min(1)
  .max(32)
  .refine(
    (value) =>
      (SHEET_STONE_COLOR_PRESETS as readonly string[]).includes(value) ||
      sheetStoneColorHexRegex.test(value),
    {
      message: 'Stone color must be red, yellow, dark_blue, blue, green, or a #RRGGBB hex value',
    }
  );

const sheetCreateSchema = z.object({
  name: z.string().min(1),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  stoneColor1: sheetStoneColorSchema.optional(),
  stoneColor2: sheetStoneColorSchema.optional(),
});

const sheetUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  stoneColor1: sheetStoneColorSchema.optional(),
  stoneColor2: sheetStoneColorSchema.optional(),
});

function mapSheetRow(sheet: SheetRow) {
  return {
    id: sheet.id,
    name: sheet.name,
    sortOrder: sheet.sort_order,
    isActive: sheet.is_active === 1,
    stoneColor1: sheet.stone_color_1,
    stoneColor2: sheet.stone_color_2,
    createdAt: sheet.created_at,
    updatedAt: sheet.updated_at,
  };
}

const divisionCreateSchema = z.object({
  name: z.string().min(1),
  sortOrder: z.number().int().optional(),
  isDefault: z.boolean().optional(),
});

const divisionUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  sortOrder: z.number().int().optional(),
  isDefault: z.boolean().optional(),
});

const teamMemberSchema = z.object({
  memberId: z.number().int().positive(),
  role: z.enum(['lead', 'second', 'third', 'fourth', 'player1', 'player2']),
  isSkip: z.boolean().optional(),
  isVice: z.boolean().optional(),
});

function getAffectedRows(result: unknown): number {
  if (typeof result !== 'object' || result === null) return 0;
  if ('changes' in result && typeof (result as { changes?: number }).changes === 'number') {
    return (result as { changes: number }).changes;
  }
  if ('rowCount' in result && typeof (result as { rowCount?: number }).rowCount === 'number') {
    return (result as { rowCount: number }).rowCount;
  }
  return 0;
}

const teamCreateSchema = z.object({
  name: z.string().optional(),
  divisionId: z.number().int().positive().optional(),
  members: z.array(teamMemberSchema).optional(),
});

const teamUpdateSchema = z.object({
  name: z.string().optional(),
  divisionId: z.number().int().positive().optional(),
});

const rosterUpdateSchema = z.object({
  members: z.array(teamMemberSchema),
});

const memberSearchQuerySchema = z.object({
  query: z.string().min(1),
  leagueId: z.coerce.number().int().positive().optional(),
});

const rosterSearchQuerySchema = z.object({
  query: z.string().min(1),
  rosterOnly: z.coerce.boolean().optional(),
});

const rosterAddSchema = z.object({
  memberId: z.number().int().positive(),
});

const rosterBulkAddSchema = z.object({
  names: z.array(z.string().min(1)).min(1),
});

const rosterSpotTypeSchema = z.object({
  isTemporarySabbaticalFill: z.boolean(),
});

const ACTIVE_SABBATICAL_STATUSES_FOR_FILL = ['active', 'returning', 'staff_overridden'] as const;

const managerAddSchema = z.object({
  memberId: z.number().int().positive(),
});

const sabbaticalAddSchema = z.object({
  memberId: z.number().int().positive(),
  partnerMemberId: z.number().int().positive().nullable().optional(),
  reason: z.string().min(1),
});

const sabbaticalRemoveSchema = z.object({
  reason: z.string().min(1),
});

const teamsPublishedSchema = z.object({
  teamsPublished: z.boolean(),
});

const idParamsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: { id: { type: 'string' } },
  required: ['id'],
} as const;

const leagueDivisionParamsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    leagueId: { type: 'string' },
    divisionId: { type: 'string' },
  },
  required: ['leagueId', 'divisionId'],
} as const;

const leagueMemberParamsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    memberId: { type: 'string' },
  },
  required: ['id', 'memberId'],
} as const;

const teamIdParamsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: { teamId: { type: 'string' } },
  required: ['teamId'],
} as const;

const rosterSearchQuerySchemaJson = {
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string' },
    rosterOnly: { type: 'boolean' },
  },
  required: ['query'],
} as const;

const memberSearchQuerySchemaJson = {
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string' },
    leagueId: { type: 'number' },
  },
  required: ['query'],
} as const;

type TeamMemberInput = z.infer<typeof teamMemberSchema>;

function normalizeOptionalName(name?: string | null): string | null {
  if (name === undefined || name === null) return null;
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getLastName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return '';
  const parts = trimmed.split(/\s+/);
  return parts[parts.length - 1] || trimmed;
}

function computeDefaultTeamName(
  format: 'teams' | 'doubles' | 'instructional',
  roster: TeamMemberInput[],
  memberNamesById: Map<number, string>
): string | null {
  const rosterShapeFormat = format === 'doubles' ? 'doubles' : 'teams';
  if (rosterShapeFormat === 'teams') {
    const skip = roster.find((member) => member.isSkip);
    if (!skip) return null;
    const name = memberNamesById.get(skip.memberId) || '';
    const lastName = getLastName(name);
    return lastName ? `Team ${lastName}` : null;
  }

  const player1 = roster.find((member) => member.role === 'player1');
  const player2 = roster.find((member) => member.role === 'player2');
  if (!player1 || !player2) return null;
  const lastName1 = getLastName(memberNamesById.get(player1.memberId) || '');
  const lastName2 = getLastName(memberNamesById.get(player2.memberId) || '');
  if (!lastName1 || !lastName2) return null;
  return `${lastName1}/${lastName2}`;
}

async function ensureRosterMembership(
  tx: DrizzleTx,
  schema: DrizzleSchema,
  leagueId: number,
  memberIds: number[]
): Promise<void> {
  if (memberIds.length === 0) return;

  const rosterRows = await tx
    .select({ member_id: schema.leagueRoster.member_id })
    .from(schema.leagueRoster)
    .where(
      and(
        eq(schema.leagueRoster.league_id, leagueId),
        inArray(schema.leagueRoster.member_id, memberIds)
      )
    );

  if (rosterRows.length !== memberIds.length) {
    throw new Error('One or more roster members are not on the league roster.');
  }
}

export async function leagueSetupRoutes(fastify: FastifyInstance) {
  // Sheets
  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/sheets',
    {
      schema: {
        tags: ['league-setup'],
        response: {
          200: sheetListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { db, schema } = getDrizzleDb();
      const sheets = await db
        .select()
        .from(schema.sheets)
        .orderBy(schema.sheets.sort_order, schema.sheets.name);

      return sheets.map((sheet: SheetRow) => mapSheetRow(sheet));
    }
  );

  fastify.post<{ Reply: ApiReply<unknown> }>(
    '/sheets',
    {
      schema: {
        tags: ['league-setup'],
        body: sheetCreateBodySchema,
        response: {
          200: sheetSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      if (!member || !(await hasClubLeagueAdministratorAccess(member))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = sheetCreateSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const result = await db
        .insert(schema.sheets)
        .values({
          name: body.name.trim(),
          sort_order: body.sortOrder ?? 0,
          is_active: body.isActive === false ? 0 : 1,
          stone_color_1: body.stoneColor1 ?? 'red',
          stone_color_2: body.stoneColor2 ?? 'yellow',
        })
        .returning();

      return mapSheetRow(result[0]);
    }
  );

  fastify.patch<{ Reply: ApiReply<unknown> }>(
    '/sheets/:id',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        body: sheetUpdateBodySchema,
        response: {
          200: sheetSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      if (!member || !(await hasClubLeagueAdministratorAccess(member))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const { id } = request.params as { id: string };
      const sheetId = parseInt(id, 10);
      const body = sheetUpdateSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const updateData: Record<string, unknown> = {};
      if (body.name !== undefined) updateData.name = body.name.trim();
      if (body.sortOrder !== undefined) updateData.sort_order = body.sortOrder;
      if (body.isActive !== undefined) updateData.is_active = body.isActive ? 1 : 0;
      if (body.stoneColor1 !== undefined) updateData.stone_color_1 = body.stoneColor1;
      if (body.stoneColor2 !== undefined) updateData.stone_color_2 = body.stoneColor2;

      if (Object.keys(updateData).length === 0) {
        return reply.code(400).send({ error: 'No updates provided' });
      }

      updateData.updated_at = sql`CURRENT_TIMESTAMP`;
      await db.update(schema.sheets).set(updateData).where(eq(schema.sheets.id, sheetId));

      const sheets = await db
        .select()
        .from(schema.sheets)
        .where(eq(schema.sheets.id, sheetId))
        .limit(1);
      if (sheets.length === 0) {
        return reply.code(404).send({ error: 'Sheet not found' });
      }

      return mapSheetRow(sheets[0]);
    }
  );

  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/sheets/:id',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      if (!member || !(await hasClubLeagueAdministratorAccess(member))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const { id } = request.params as { id: string };
      const sheetId = parseInt(id, 10);
      const { db, schema } = getDrizzleDb();

      await db.delete(schema.sheets).where(eq(schema.sheets.id, sheetId));
      return { success: true };
    }
  );

  // Divisions
  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/divisions',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: divisionListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);
      const { db, schema } = getDrizzleDb();

      const divisions = await db
        .select()
        .from(schema.leagueDivisions)
        .where(eq(schema.leagueDivisions.league_id, leagueId))
        .orderBy(schema.leagueDivisions.name);

      return divisions.map((division: DivisionRow) => ({
        id: division.id,
        leagueId: division.league_id,
        name: division.name,
        sortOrder: division.sort_order,
        isDefault: division.is_default === 1,
      }));
    }
  );

  fastify.post<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/divisions',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        body: divisionCreateBodySchema,
        response: {
          200: divisionSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = divisionCreateSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const result = await db
        .insert(schema.leagueDivisions)
        .values({
          league_id: leagueId,
          name: body.name.trim(),
          sort_order: 0,
          is_default: 0,
        })
        .returning();
      const division = result[0];

      return {
        id: division.id,
        leagueId: division.league_id,
        name: division.name,
        sortOrder: division.sort_order,
        isDefault: division.is_default === 1,
      };
    }
  );

  fastify.patch<{ Reply: ApiReply<unknown> }>(
    '/leagues/:leagueId/divisions/:divisionId',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueDivisionParamsSchema,
        body: divisionUpdateBodySchema,
        response: {
          200: divisionSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { leagueId: leagueIdRaw, divisionId: divisionIdRaw } = request.params as {
        leagueId: string;
        divisionId: string;
      };
      const leagueId = parseInt(leagueIdRaw, 10);
      const divisionId = parseInt(divisionIdRaw, 10);

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = divisionUpdateSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const divisions = await db
        .select()
        .from(schema.leagueDivisions)
        .where(eq(schema.leagueDivisions.id, divisionId))
        .limit(1);

      const division = divisions[0];
      if (!division || division.league_id !== leagueId) {
        return reply.code(404).send({ error: 'Division not found' });
      }

      const divisionCount = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(schema.leagueDivisions)
        .where(eq(schema.leagueDivisions.league_id, leagueId));

      if (Number(divisionCount[0]?.count || 0) <= 1) {
        return reply.code(400).send({ error: 'A league must have at least one division.' });
      }

      const updateData: Record<string, unknown> = {};
      if (body.name !== undefined) updateData.name = body.name.trim();
      if (body.sortOrder !== undefined) updateData.sort_order = body.sortOrder;

      if (Object.keys(updateData).length === 0) {
        return reply.code(400).send({ error: 'No updates provided' });
      }

      updateData.updated_at = sql`CURRENT_TIMESTAMP`;
      await db
        .update(schema.leagueDivisions)
        .set(updateData)
        .where(eq(schema.leagueDivisions.id, divisionId));

      const updated = await db
        .select()
        .from(schema.leagueDivisions)
        .where(eq(schema.leagueDivisions.id, divisionId))
        .limit(1);

      const updatedDivision = updated[0];
      return {
        id: updatedDivision.id,
        leagueId: updatedDivision.league_id,
        name: updatedDivision.name,
        sortOrder: updatedDivision.sort_order,
        isDefault: updatedDivision.is_default === 1,
      };
    }
  );

  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:leagueId/divisions/:divisionId',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueDivisionParamsSchema,
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { leagueId: leagueIdRaw, divisionId: divisionIdRaw } = request.params as {
        leagueId: string;
        divisionId: string;
      };
      const leagueId = parseInt(leagueIdRaw, 10);
      const divisionId = parseInt(divisionIdRaw, 10);

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const { db, schema } = getDrizzleDb();

      const divisions = await db
        .select()
        .from(schema.leagueDivisions)
        .where(eq(schema.leagueDivisions.id, divisionId))
        .limit(1);

      const division = divisions[0];
      if (!division || division.league_id !== leagueId) {
        return reply.code(404).send({ error: 'Division not found' });
      }

      const teams = await db
        .select({ id: schema.leagueTeams.id })
        .from(schema.leagueTeams)
        .where(eq(schema.leagueTeams.division_id, divisionId))
        .limit(1);

      if (teams.length > 0) {
        return reply.code(400).send({ error: 'Cannot delete a division with teams.' });
      }

      await db.delete(schema.leagueDivisions).where(eq(schema.leagueDivisions.id, divisionId));

      return { success: true };
    }
  );

  // League roster
  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/roster',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: rosterListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }
      if (await forbidIfLeagueProcessingHidden(member, leagueId, reply)) return;

      const { db, schema } = getDrizzleDb();
      const rosterRows = (await db
        .select({
          member_id: schema.leagueRoster.member_id,
          name: schema.members.name,
          email: schema.members.email,
          guardian_email: schema.members.guardian_email,
          date_of_birth: schema.members.date_of_birth,
          placement_type: schema.leagueRoster.placement_type,
          is_temporary_sabbatical_fill: schema.leagueRoster.is_temporary_sabbatical_fill,
        })
        .from(schema.leagueRoster)
        .innerJoin(schema.members, eq(schema.leagueRoster.member_id, schema.members.id))
        .where(eq(schema.leagueRoster.league_id, leagueId))
        .orderBy(schema.members.name)) as {
        member_id: number;
        name: string;
        email: string | null;
        placement_type: string | null;
        is_temporary_sabbatical_fill: number | boolean | null;
      }[];

      const rosterMemberIds = rosterRows.map((row) => row.member_id);
      const assignments = rosterMemberIds.length
        ? ((await db
            .select({
              member_id: schema.teamMembers.member_id,
              team_id: schema.leagueTeams.id,
              team_name: schema.leagueTeams.name,
            })
            .from(schema.teamMembers)
            .innerJoin(schema.leagueTeams, eq(schema.teamMembers.team_id, schema.leagueTeams.id))
            .where(
              and(
                eq(schema.leagueTeams.league_id, leagueId),
                inArray(schema.teamMembers.member_id, rosterMemberIds)
              )
            )) as { member_id: number; team_id: number; team_name: string | null }[])
        : [];

      const assignmentMap = new Map<number, { teamId: number; teamName: string | null }>();
      for (const entry of assignments) {
        assignmentMap.set(entry.member_id, { teamId: entry.team_id, teamName: entry.team_name });
      }

      const includeRegistrationStatus = await hasLeagueSetupAccess(member, leagueId);
      // Guarantee labels and manager insights are manager-only; skip those lookups for other viewers.
      const statusByMemberId = includeRegistrationStatus
        ? await loadRosterRegistrationStatuses(leagueId, rosterMemberIds)
        : new Map();
      const managerInsightsByMemberId = includeRegistrationStatus
        ? await loadLeagueRosterManagerInsights(leagueId, rosterMemberIds)
        : new Map();

      const includePlacement = memberCanViewRosterPlacement(member);
      const sessionLeagueCountByMemberId = new Map<number, number>();
      const predecessorTemporaryFillMemberIds = new Set<number>();
      if (includePlacement && rosterMemberIds.length > 0) {
        const [leagueRow] = (await db
          .select({
            sessionId: schema.leagues.session_id,
            predecessorLeagueId: schema.leagues.predecessor_league_id,
          })
          .from(schema.leagues)
          .where(eq(schema.leagues.id, leagueId))
          .limit(1)) as { sessionId: number | null; predecessorLeagueId: number | null }[];
        if (leagueRow?.sessionId != null) {
          const countRows = (await db
            .select({
              memberId: schema.leagueRoster.member_id,
              count: sql<number>`count(*)`,
            })
            .from(schema.leagueRoster)
            .innerJoin(schema.leagues, eq(schema.leagueRoster.league_id, schema.leagues.id))
            .where(
              and(
                eq(schema.leagues.session_id, leagueRow.sessionId),
                inArray(schema.leagueRoster.member_id, rosterMemberIds),
              ),
            )
            .groupBy(schema.leagueRoster.member_id)) as { memberId: number; count: number }[];
          for (const row of countRows) {
            sessionLeagueCountByMemberId.set(row.memberId, Number(row.count) || 0);
          }
        }
        if (leagueRow?.predecessorLeagueId != null) {
          const predecessorFillRows = (await db
            .select({ memberId: schema.leagueRoster.member_id })
            .from(schema.leagueRoster)
            .where(
              and(
                eq(schema.leagueRoster.league_id, leagueRow.predecessorLeagueId),
                inArray(schema.leagueRoster.member_id, rosterMemberIds),
                eq(schema.leagueRoster.is_temporary_sabbatical_fill, 1),
              ),
            )) as { memberId: number }[];
          for (const row of predecessorFillRows) {
            predecessorTemporaryFillMemberIds.add(row.memberId);
          }
        }
      }

      return rosterRows.map((row) => {
        const assignment = assignmentMap.get(row.member_id);
        const status = statusByMemberId.get(row.member_id);
        const insights =
          managerInsightsByMemberId.get(row.member_id) ?? emptyLeagueRosterManagerInsight();
        return {
          memberId: row.member_id,
          name: row.name,
          ...memberContactEmails(row),
          assignedTeamId: assignment?.teamId ?? null,
          assignedTeamName: assignment?.teamName ?? null,
          guaranteeLabel: status?.guaranteeLabel ?? null,
          priorityRank: status?.priorityRank ?? null,
          placementSource: includePlacement
            ? deriveRosterPlacementSource({
                placementType: row.placement_type,
                sessionLeagueCount: sessionLeagueCountByMemberId.get(row.member_id) ?? 1,
                predecessorWasTemporaryFill: predecessorTemporaryFillMemberIds.has(row.member_id),
              })
            : null,
          isTemporarySabbaticalFill: includePlacement
            ? Number(row.is_temporary_sabbatical_fill) === 1
            : false,
          totalExperienceYears: insights.totalExperienceYears,
          clubTenure: insights.clubTenure,
          previousSessionName: insights.previousSessionName,
          previousSessionLeagues: insights.previousSessionLeagues,
        };
      });
    }
  );

  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/declared-teams',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: declaredByotTeamListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }
      if (Number.isNaN(leagueId)) {
        return reply.code(400).send({ error: 'Invalid league id.' });
      }
      if (await forbidIfLeagueProcessingHidden(member, leagueId, reply)) return;

      const { listDeclaredByotTeamsForLeagueRoster } = await import(
        '../registration/byotDeclaredTeamService.js'
      );
      const teams = await listDeclaredByotTeamsForLeagueRoster(leagueId, {
        includeGuaranteeLabels: await hasLeagueSetupAccess(member, leagueId),
      });
      if (teams == null) {
        return reply.code(404).send({ error: 'League not found.' });
      }
      return teams;
    }
  );

  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/roster/potentials',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: rosterPotentialsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }
      if (Number.isNaN(leagueId)) {
        return reply.code(400).send({ error: 'Invalid league id.' });
      }
      if (!(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      if (await forbidIfLeagueProcessingHidden(member, leagueId, reply)) return;

      const { loadLeagueRosterPotentials } = await import('../registration/leagueRosterPotentials.js');
      const potentials = await loadLeagueRosterPotentials(leagueId);
      if (potentials == null) {
        return reply.code(404).send({ error: 'League not found.' });
      }
      return potentials;
    }
  );

  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/roster/unassigned',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: rosterUnassignedResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const { db, schema } = getDrizzleDb();
      const assignedRows = (await db
        .select({ member_id: schema.teamMembers.member_id })
        .from(schema.teamMembers)
        .innerJoin(schema.leagueTeams, eq(schema.teamMembers.team_id, schema.leagueTeams.id))
        .where(eq(schema.leagueTeams.league_id, leagueId))) as { member_id: number }[];

      const assignedIds = assignedRows.map((row) => row.member_id);
      const rosterRows = (await db
        .select({
          member_id: schema.leagueRoster.member_id,
          name: schema.members.name,
          email: schema.members.email,
          guardian_email: schema.members.guardian_email,
          date_of_birth: schema.members.date_of_birth,
        })
        .from(schema.leagueRoster)
        .innerJoin(schema.members, eq(schema.leagueRoster.member_id, schema.members.id))
        .where(
          and(
            eq(schema.leagueRoster.league_id, leagueId),
            assignedIds.length > 0
              ? notInArray(schema.leagueRoster.member_id, assignedIds)
              : sql`1=1`
          )
        )
        .orderBy(schema.members.name)) as {
        member_id: number;
        name: string;
        email: string | null;
      }[];

      return rosterRows.map((row) => ({
        memberId: row.member_id,
        name: row.name,
        ...memberContactEmails(row),
      }));
    }
  );

  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/roster/search',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        querystring: rosterSearchQuerySchemaJson,
        response: {
          200: rosterSearchResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);
      const { query, rosterOnly } = rosterSearchQuerySchema.parse(request.query ?? {});

      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      if (rosterOnly) {
        if (!(await hasLeagueSetupAccess(member, leagueId))) {
          return reply.code(403).send({ error: 'Forbidden' });
        }
      } else if (!(await hasLeagueAdministratorAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const search = `%${query.toLowerCase()}%`;
      const { db, schema } = getDrizzleDb();
      const today = todayDateString();

      if (rosterOnly) {
        const rows = (await db
          .select({
            id: schema.members.id,
            name: schema.members.name,
            email: schema.members.email,
            guardian_email: schema.members.guardian_email,
            date_of_birth: schema.members.date_of_birth,
          })
          .from(schema.leagueRoster)
          .innerJoin(schema.members, eq(schema.leagueRoster.member_id, schema.members.id))
          .where(
            and(
              eq(schema.leagueRoster.league_id, leagueId),
              memberIsNotSocialCondition(schema, today),
              or(
                sql`LOWER(${schema.members.name}) LIKE ${search}`,
                sql`LOWER(COALESCE(${schema.members.email}, '')) LIKE ${search}`
              )
            )
          )
          .orderBy(schema.members.name, desc(schema.members.id))
          .limit(20)) as { id: number; name: string; email: string | null }[];

        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          ...memberContactEmails(row),
        }));
      }

      const rosterIds = (await db
        .select({ member_id: schema.leagueRoster.member_id })
        .from(schema.leagueRoster)
        .where(eq(schema.leagueRoster.league_id, leagueId))) as { member_id: number }[];

      const rosterIdSet = rosterIds.map((row) => row.member_id);
      const rows = (await db
        .select({
          id: schema.members.id,
          name: schema.members.name,
          email: schema.members.email,
          guardian_email: schema.members.guardian_email,
          date_of_birth: schema.members.date_of_birth,
        })
        .from(schema.members)
        .where(
          and(
            rosterIdSet.length > 0 ? notInArray(schema.members.id, rosterIdSet) : sql`1=1`,
            memberIsNotSocialCondition(schema, today),
            or(
              sql`LOWER(${schema.members.name}) LIKE ${search}`,
              sql`LOWER(COALESCE(${schema.members.email}, '')) LIKE ${search}`
            )
          )
        )
        .orderBy(schema.members.name, desc(schema.members.id))
        .limit(20)) as { id: number; name: string; email: string | null }[];

      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        ...memberContactEmails(row),
      }));
    }
  );

  fastify.post<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/roster',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        body: rosterAddBodySchema,
        response: {
          200: rosterAddResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member || !(await hasLeagueAdministratorAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = rosterAddSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const existing = await db
        .select({ id: schema.leagueRoster.id })
        .from(schema.leagueRoster)
        .where(
          and(
            eq(schema.leagueRoster.league_id, leagueId),
            eq(schema.leagueRoster.member_id, body.memberId)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        return reply.code(409).send({ error: 'Member is already on the league roster.' });
      }

      const memberRows = await db
        .select({ id: schema.members.id, lifetime_member: schema.members.lifetime_member })
        .from(schema.members)
        .where(eq(schema.members.id, body.memberId))
        .limit(1);

      if (memberRows.length === 0) {
        return reply.code(404).send({ error: 'Member not found.' });
      }

      const membershipStatus = await getMemberMembershipStatus(body.memberId, {
        isLifetimeMember: (memberRows[0].lifetime_member ?? 0) === 1,
      });
      if (membershipStatus.isSocialMember) {
        return reply
          .code(400)
          .send({ error: 'Social members cannot be added to a league roster.' });
      }

      const result = await db.transaction(async (tx) => {
        const inserted = await tx
          .insert(schema.leagueRoster)
          .values({ league_id: leagueId, member_id: body.memberId })
          .returning();
        await removeWaitlistEntriesForRosteredMembers({
          executor: tx,
          leagueId,
          memberIds: [body.memberId],
          actorMemberId: member.id,
          source: 'staff_action',
        });
        return inserted;
      });

      return { id: result[0].id, leagueId, memberId: body.memberId };
    }
  );

  fastify.post<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/roster/bulk',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        body: rosterBulkBodySchema,
        response: {
          200: rosterBulkResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member || !(await hasLeagueAdministratorAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = rosterBulkAddSchema.parse(request.body);
      const rawNames = body.names.map((name) => name.trim()).filter(Boolean);
      if (rawNames.length === 0) {
        return reply.code(400).send({ error: 'No names provided.' });
      }

      const normalizedNames = rawNames.map((name) => name.toLowerCase());
      const uniqueNormalized = Array.from(new Set(normalizedNames));
      const { db, schema } = getDrizzleDb();
      const today = todayDateString();

      const lowerName = sql<string>`LOWER(${schema.members.name})`;
      const exactRows = (await db
        .select({
          id: schema.members.id,
          name: schema.members.name,
          email: schema.members.email,
          guardian_email: schema.members.guardian_email,
          date_of_birth: schema.members.date_of_birth,
          lowerName,
        })
        .from(schema.members)
        .where(
          and(
            memberIsNotSocialCondition(schema, today),
            inArray(lowerName, uniqueNormalized)
          )
        )
        .orderBy(schema.members.name)) as {
        id: number;
        name: string;
        email: string | null;
        lowerName: string;
      }[];

      const exactMap = new Map<string, { id: number; name: string; email: string | null }[]>();
      for (const row of exactRows) {
        const list = exactMap.get(row.lowerName) ?? [];
        list.push({ id: row.id, name: row.name, ...memberContactEmails(row) });
        exactMap.set(row.lowerName, list);
      }

      const unmatched: {
        name: string;
        candidates: { id: number; name: string; email: string | null }[];
      }[] = [];
      const matchedIds: number[] = [];
      const matchedNames: string[] = [];

      rawNames.forEach((name, index) => {
        const normalized = normalizedNames[index];
        const matches = exactMap.get(normalized) ?? [];
        if (matches.length === 1) {
          matchedIds.push(matches[0].id);
          matchedNames.push(name);
        } else {
          unmatched.push({ name, candidates: matches });
        }
      });

      const uniqueMatchedIds = Array.from(new Set(matchedIds));
      const existingRows = uniqueMatchedIds.length
        ? ((await db
            .select({ member_id: schema.leagueRoster.member_id })
            .from(schema.leagueRoster)
            .where(
              and(
                eq(schema.leagueRoster.league_id, leagueId),
                inArray(schema.leagueRoster.member_id, uniqueMatchedIds)
              )
            )) as {
            member_id: number;
          }[])
        : [];
      const existingIds = new Set(existingRows.map((row) => row.member_id));

      const toInsert = uniqueMatchedIds.filter((id) => !existingIds.has(id));
      if (toInsert.length > 0) {
        await db.transaction(async (tx) => {
          await tx
            .insert(schema.leagueRoster)
            .values(toInsert.map((memberId) => ({ league_id: leagueId, member_id: memberId })))
            .onConflictDoNothing();
          await removeWaitlistEntriesForRosteredMembers({
            executor: tx,
            leagueId,
            memberIds: toInsert,
            actorMemberId: member.id,
            source: 'staff_action',
          });
        });
      }

      for (const entry of unmatched) {
        if (entry.candidates.length > 0) continue;
        const search = `%${entry.name.toLowerCase()}%`;
        const suggestions = (await db
          .select({
            id: schema.members.id,
            name: schema.members.name,
            email: schema.members.email,
            guardian_email: schema.members.guardian_email,
            date_of_birth: schema.members.date_of_birth,
          })
          .from(schema.members)
          .where(
            and(
              memberIsNotSocialCondition(schema, today),
              or(
                sql`LOWER(${schema.members.name}) LIKE ${search}`,
                sql`LOWER(COALESCE(${schema.members.email}, '')) LIKE ${search}`
              )
            )
          )
          .orderBy(schema.members.name)
          .limit(5)) as { id: number; name: string; email: string | null }[];
        entry.candidates = suggestions;
      }

      return {
        addedCount: toInsert.length,
        alreadyOnRosterCount: existingIds.size,
        matchedCount: uniqueMatchedIds.length,
        matchedNames,
        unmatched,
      };
    }
  );

  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/roster/:memberId',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueMemberParamsSchema,
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id, memberId } = request.params as { id: string; memberId: string };
      const leagueId = parseInt(id, 10);
      const memberIdNum = parseInt(memberId, 10);

      if (!member || !(await hasLeagueAdministratorAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const { db } = getDrizzleDb();
      const removed = await db.transaction((tx) =>
        removeMembersFromLeagueRoster({ executor: tx, leagueId, memberIds: [memberIdNum] }),
      );

      if (removed === 0) {
        return reply.code(404).send({ error: 'Roster member not found.' });
      }

      return { success: true };
    }
  );

  fastify.patch<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/roster/:memberId',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueMemberParamsSchema,
        body: rosterSpotTypeBodySchema,
        response: {
          200: rosterSpotTypeResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id, memberId } = request.params as { id: string; memberId: string };
      const leagueId = parseInt(id, 10);
      const memberIdNum = parseInt(memberId, 10);

      if (!member || !(await hasLeagueAdministratorAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      if (!Number.isInteger(leagueId) || !Number.isInteger(memberIdNum)) {
        return reply.code(400).send({ error: 'Invalid league or member id.' });
      }

      const body = rosterSpotTypeSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();
      const [rosterRow] = await db
        .select({
          id: schema.leagueRoster.id,
          placement_type: schema.leagueRoster.placement_type,
          is_temporary_sabbatical_fill: schema.leagueRoster.is_temporary_sabbatical_fill,
          related_sabbatical_id: schema.leagueRoster.related_sabbatical_id,
        })
        .from(schema.leagueRoster)
        .where(
          and(
            eq(schema.leagueRoster.league_id, leagueId),
            eq(schema.leagueRoster.member_id, memberIdNum),
          ),
        )
        .limit(1);

      if (!rosterRow) {
        return reply.code(404).send({ error: 'Roster member not found.' });
      }

      let availableSabbaticalId: number | null = null;
      const currentTemporary = Number(rosterRow.is_temporary_sabbatical_fill) === 1;
      if (body.isTemporarySabbaticalFill && rosterRow.related_sabbatical_id == null) {
        const [sabbatical] = await db
          .select({ id: schema.curlingLeagueSabbaticals.id })
          .from(schema.curlingLeagueSabbaticals)
          .where(
            and(
              eq(schema.curlingLeagueSabbaticals.current_league_id, leagueId),
              inArray(schema.curlingLeagueSabbaticals.status, [...ACTIVE_SABBATICAL_STATUSES_FOR_FILL]),
            ),
          )
          .limit(1);
        availableSabbaticalId = sabbatical?.id ?? null;
      }

      const next = nextRosterSpotTypeFields({
        isTemporarySabbaticalFill: body.isTemporarySabbaticalFill,
        placementType: (rosterRow.placement_type ?? null) as LeagueRosterPlacementTypeSqlite | null,
        relatedSabbaticalId: rosterRow.related_sabbatical_id ?? null,
        availableSabbaticalId,
      });

      if (
        currentTemporary === next.isTemporarySabbaticalFill &&
        (rosterRow.placement_type ?? null) === next.placementType &&
        (rosterRow.related_sabbatical_id ?? null) === next.relatedSabbaticalId
      ) {
        return { isTemporarySabbaticalFill: next.isTemporarySabbaticalFill };
      }

      await db.transaction(async (tx) => {
        await tx
          .update(schema.leagueRoster)
          .set({
            is_temporary_sabbatical_fill: next.isTemporarySabbaticalFill ? 1 : 0,
            placement_type: next.placementType,
            related_sabbatical_id: next.relatedSabbaticalId,
            updated_at: sql`CURRENT_TIMESTAMP`,
          })
          .where(eq(schema.leagueRoster.id, rosterRow.id));
        await removeWaitlistEntriesForRosteredMembers({
          executor: tx,
          leagueId,
          memberIds: [memberIdNum],
          actorMemberId: member.id,
          source: 'staff_action',
        });
      });

      return { isTemporarySabbaticalFill: next.isTemporarySabbaticalFill };
    }
  );

  // League managers
  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/managers',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: managerListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { db, schema } = getDrizzleDb();
      const rows = (await db
        .select({
          member_id: schema.leagueMemberRoles.member_id,
          name: schema.members.name,
          email: schema.members.email,
          guardian_email: schema.members.guardian_email,
          date_of_birth: schema.members.date_of_birth,
        })
        .from(schema.leagueMemberRoles)
        .innerJoin(schema.members, eq(schema.leagueMemberRoles.member_id, schema.members.id))
        .where(
          and(
            eq(schema.leagueMemberRoles.league_id, leagueId),
            eq(schema.leagueMemberRoles.role, 'league_manager')
          )
        )
        .orderBy(schema.members.name)) as {
        member_id: number;
        name: string;
        email: string | null;
      }[];

      return rows.map((row: { member_id: number; name: string; email: string | null }) => ({
        memberId: row.member_id,
        name: row.name,
        ...memberContactEmails(row),
      }));
    }
  );

  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/managers/search',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        querystring: rosterSearchQuerySchemaJson,
        response: {
          200: managerSearchResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);
      const { query } = rosterSearchQuerySchema.parse(request.query ?? {});

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const search = `%${query.toLowerCase()}%`;
      const { db, schema } = getDrizzleDb();
      const today = todayDateString();
      const existingManagerRows = (await db
        .select({ member_id: schema.leagueMemberRoles.member_id })
        .from(schema.leagueMemberRoles)
        .where(
          and(
            eq(schema.leagueMemberRoles.league_id, leagueId),
            eq(schema.leagueMemberRoles.role, 'league_manager')
          )
        )) as { member_id: number }[];

      const existingIds = existingManagerRows.map((row) => row.member_id);
      const rows = (await db
        .select({
          id: schema.members.id,
          name: schema.members.name,
          email: schema.members.email,
          guardian_email: schema.members.guardian_email,
          date_of_birth: schema.members.date_of_birth,
        })
        .from(schema.members)
        .where(
          and(
            existingIds.length > 0 ? notInArray(schema.members.id, existingIds) : sql`1=1`,
            memberHasActiveMembershipCondition(schema, today),
            or(
              sql`LOWER(${schema.members.name}) LIKE ${search}`,
              sql`LOWER(COALESCE(${schema.members.email}, '')) LIKE ${search}`
            )
          )
        )
        .orderBy(schema.members.name, desc(schema.members.id))
        .limit(20)) as { id: number; name: string; email: string | null }[];

      return rows.map((row: { id: number; name: string; email: string | null }) => ({
        id: row.id,
        name: row.name,
        ...memberContactEmails(row),
      }));
    }
  );

  fastify.post<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/managers',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        body: managerAddBodySchema,
        response: {
          200: managerAddResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = managerAddSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const memberRows = await db
        .select({ id: schema.members.id })
        .from(schema.members)
        .where(eq(schema.members.id, body.memberId))
        .limit(1);

      if (memberRows.length === 0) {
        return reply.code(404).send({ error: 'Member not found.' });
      }

      if (await isMemberExpired(db, schema, body.memberId)) {
        return reply.code(400).send({ error: 'Cannot add an expired member as a league manager.' });
      }

      const result = await db
        .insert(schema.leagueMemberRoles)
        .values({ member_id: body.memberId, league_id: leagueId, role: 'league_manager' })
        .onConflictDoNothing()
        .returning();

      return {
        id: result[0]?.id,
        leagueId,
        memberId: body.memberId,
      };
    }
  );

  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/managers/:memberId',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueMemberParamsSchema,
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id, memberId } = request.params as { id: string; memberId: string };
      const leagueId = parseInt(id, 10);
      const memberIdNum = parseInt(memberId, 10);

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const { db, schema } = getDrizzleDb();
      const result = await db
        .delete(schema.leagueMemberRoles)
        .where(
          and(
            eq(schema.leagueMemberRoles.member_id, memberIdNum),
            eq(schema.leagueMemberRoles.league_id, leagueId),
            eq(schema.leagueMemberRoles.role, 'league_manager')
          )
        );

      if (getAffectedRows(result) === 0) {
        return reply.code(404).send({ error: 'Manager not found.' });
      }

      return { success: true };
    }
  );

  // League sabbaticals
  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/sabbaticals',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: sabbaticalListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      try {
        return await listLeagueSabbaticals(leagueId);
      } catch (error) {
        if (error instanceof SabbaticalStaffValidationError) {
          return reply.code(400).send({ error: 'Validation failed', details: error.details });
        }
        throw error;
      }
    }
  );

  fastify.post<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/sabbaticals',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        body: sabbaticalAddBodySchema,
        response: {
          200: sabbaticalAddResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member || !hasScope(member.authz, 'members.manage')) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = sabbaticalAddSchema.parse(request.body);
      try {
        return await addLeagueSabbatical({
          leagueId,
          memberId: body.memberId,
          partnerMemberId: body.partnerMemberId ?? null,
          reason: body.reason,
          actorMemberId: member.id,
        });
      } catch (error) {
        if (error instanceof SabbaticalStaffValidationError) {
          return reply.code(400).send({ error: 'Validation failed', details: error.details });
        }
        throw error;
      }
    }
  );

  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/sabbaticals/:memberId',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueMemberParamsSchema,
        body: sabbaticalRemoveBodySchema,
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id, memberId } = request.params as { id: string; memberId: string };
      const leagueId = parseInt(id, 10);
      const memberIdNum = parseInt(memberId, 10);

      if (!member || !hasScope(member.authz, 'members.manage')) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = sabbaticalRemoveSchema.parse(request.body ?? {});
      try {
        return await removeLeagueSabbatical({
          leagueId,
          memberId: memberIdNum,
          reason: body.reason,
          actorMemberId: member.id,
        });
      } catch (error) {
        if (error instanceof SabbaticalStaffValidationError) {
          return reply.code(400).send({ error: 'Validation failed', details: error.details });
        }
        throw error;
      }
    }
  );

  fastify.patch<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/teams-published',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        body: teamsPublishedBodySchema,
        response: {
          200: teamsPublishedResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = teamsPublishedSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const leagues = await db
        .select({ id: schema.leagues.id })
        .from(schema.leagues)
        .where(eq(schema.leagues.id, leagueId))
        .limit(1);
      if (leagues.length === 0) {
        return reply.code(404).send({ error: 'League not found' });
      }

      if (await leagueAllowsDropIns(leagueId)) {
        return reply.code(400).send({ error: DROP_IN_LEAGUE_NO_TEAMS_MESSAGE });
      }

      await db
        .update(schema.leagues)
        .set({
          teams_published: body.teamsPublished ? 1 : 0,
          updated_at: sql`CURRENT_TIMESTAMP`,
        })
        .where(eq(schema.leagues.id, leagueId));

      return { teamsPublished: body.teamsPublished };
    }
  );

  // Teams and rosters
  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/teams',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        response: {
          200: teamListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);
      if (await forbidIfLeagueProcessingHidden(member, leagueId, reply)) return;

      const { db, schema } = getDrizzleDb();

      const teams = (await db
        .select({
          id: schema.leagueTeams.id,
          league_id: schema.leagueTeams.league_id,
          division_id: schema.leagueTeams.division_id,
          name: schema.leagueTeams.name,
          division_name: schema.leagueDivisions.name,
        })
        .from(schema.leagueTeams)
        .innerJoin(
          schema.leagueDivisions,
          eq(schema.leagueTeams.division_id, schema.leagueDivisions.id)
        )
        .where(eq(schema.leagueTeams.league_id, leagueId))
        .orderBy(schema.leagueDivisions.sort_order, schema.leagueTeams.name)) as {
        id: number;
        league_id: number;
        division_id: number;
        name: string | null;
        division_name: string;
      }[];

      const teamIds = teams.map((team) => team.id);
      const rosterRows = teamIds.length
        ? ((await db
            .select({
              team_id: schema.teamMembers.team_id,
              member_id: schema.teamMembers.member_id,
              member_name: schema.members.name,
              role: schema.teamMembers.role,
              is_skip: schema.teamMembers.is_skip,
              is_vice: schema.teamMembers.is_vice,
            })
            .from(schema.teamMembers)
            .innerJoin(schema.members, eq(schema.teamMembers.member_id, schema.members.id))
            .where(inArray(schema.teamMembers.team_id, teamIds))
            .orderBy(schema.teamMembers.team_id, schema.teamMembers.role)) as {
            team_id: number;
            member_id: number;
            member_name: string;
            role: string;
            is_skip: number;
            is_vice: number;
          }[])
        : [];

      const rosterByTeam = new Map<
        number,
        Array<{ memberId: number; name: string; role: string; isSkip: boolean; isVice: boolean }>
      >();
      for (const row of rosterRows) {
        const list = rosterByTeam.get(row.team_id) ?? [];
        list.push({
          memberId: row.member_id,
          name: row.member_name,
          role: row.role,
          isSkip: row.is_skip === 1,
          isVice: row.is_vice === 1,
        });
        rosterByTeam.set(row.team_id, list);
      }

      return teams.map((team) => ({
        id: team.id,
        leagueId: team.league_id,
        divisionId: team.division_id,
        divisionName: team.division_name,
        name: team.name,
        roster: rosterByTeam.get(team.id) ?? [],
      }));
    }
  );

  fastify.post<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/teams',
    {
      schema: {
        tags: ['league-setup'],
        params: idParamsSchema,
        body: teamCreateBodySchema,
        response: {
          200: teamResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { id } = request.params as { id: string };
      const leagueId = parseInt(id, 10);

      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const body = teamCreateSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const leagues = await db
        .select({ format: schema.leagues.format })
        .from(schema.leagues)
        .where(eq(schema.leagues.id, leagueId))
        .limit(1);

      if (leagues.length === 0) {
        return reply.code(404).send({ error: 'League not found' });
      }

      if (await leagueAllowsDropIns(leagueId)) {
        return reply.code(400).send({ error: DROP_IN_LEAGUE_NO_TEAMS_MESSAGE });
      }

      const format = leagues[0].format;

      let divisionId = body.divisionId;
      if (!divisionId) {
        const defaultDivisions = await db
          .select({ id: schema.leagueDivisions.id })
          .from(schema.leagueDivisions)
          .where(
            and(
              eq(schema.leagueDivisions.league_id, leagueId),
              eq(schema.leagueDivisions.is_default, 1)
            )
          )
          .limit(1);

        if (defaultDivisions.length === 0) {
          return reply.code(400).send({ error: 'Default division not found for league.' });
        }
        divisionId = defaultDivisions[0].id;
      } else {
        const divisions = await db
          .select({ id: schema.leagueDivisions.id })
          .from(schema.leagueDivisions)
          .where(
            and(
              eq(schema.leagueDivisions.id, divisionId),
              eq(schema.leagueDivisions.league_id, leagueId)
            )
          )
          .limit(1);
        if (divisions.length === 0) {
          return reply.code(400).send({ error: 'Division does not belong to league.' });
        }
      }

      const normalizedName = normalizeOptionalName(body.name);

      const result = await db
        .insert(schema.leagueTeams)
        .values({
          league_id: leagueId,
          division_id: divisionId,
          name: normalizedName,
        })
        .returning();

      const team = result[0];

      if (body.members && body.members.length > 0) {
        try {
          const roster = validateLeagueTeamRoster(format, body.members);
          const memberIds = roster.map((entry) => entry.memberId);
          await db.transaction(async (tx: DrizzleTx) => {
            await tx.delete(schema.teamMembers).where(eq(schema.teamMembers.team_id, team.id));

            const existingMembers = (await tx
              .select({ id: schema.members.id, name: schema.members.name })
              .from(schema.members)
              .where(inArray(schema.members.id, memberIds))) as { id: number; name: string }[];

            if (existingMembers.length !== memberIds.length) {
              throw new Error('One or more roster members do not exist.');
            }

            await ensureRosterMembership(tx, schema, leagueId, memberIds);

            const memberNameMap = new Map<number, string>(
              existingMembers.map((entry) => [entry.id, entry.name])
            );

            const conflicts = await tx
              .select({
                member_id: schema.teamMembers.member_id,
                team_id: schema.teamMembers.team_id,
              })
              .from(schema.teamMembers)
              .innerJoin(schema.leagueTeams, eq(schema.teamMembers.team_id, schema.leagueTeams.id))
              .where(
                and(
                  eq(schema.leagueTeams.league_id, leagueId),
                  inArray(schema.teamMembers.member_id, memberIds)
                )
              );

            if (conflicts.length > 0) {
              throw new Error('One or more members already belong to another team in this league.');
            }

            await tx.insert(schema.teamMembers).values(
              roster.map((entry) => ({
                team_id: team.id,
                member_id: entry.memberId,
                role: entry.role,
                is_skip: entry.isSkip ? 1 : 0,
                is_vice: entry.isVice ? 1 : 0,
              }))
            );

            if (!normalizedName) {
              const defaultName = computeDefaultTeamName(format, roster, memberNameMap);
              if (defaultName) {
                await tx
                  .update(schema.leagueTeams)
                  .set({ name: defaultName, updated_at: sql`CURRENT_TIMESTAMP` })
                  .where(eq(schema.leagueTeams.id, team.id));
                team.name = defaultName;
              }
            }
          });
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Invalid roster';
          return reply.code(400).send({ error: message });
        }
      }

      return {
        id: team.id,
        leagueId: team.league_id,
        divisionId: team.division_id,
        name: team.name,
      };
    }
  );

  fastify.patch<{ Reply: ApiReply<unknown> }>(
    '/teams/:teamId',
    {
      schema: {
        tags: ['league-setup'],
        params: teamIdParamsSchema,
        body: teamUpdateBodySchema,
        response: {
          200: teamResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { teamId } = request.params as { teamId: string };
      const id = parseInt(teamId, 10);

      const body = teamUpdateSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const teams = await db
        .select({
          id: schema.leagueTeams.id,
          league_id: schema.leagueTeams.league_id,
          division_id: schema.leagueTeams.division_id,
        })
        .from(schema.leagueTeams)
        .where(eq(schema.leagueTeams.id, id))
        .limit(1);

      const team = teams[0];
      if (!team) {
        return reply.code(404).send({ error: 'Team not found' });
      }

      if (!member || !(await hasLeagueSetupAccess(member, team.league_id))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      if (await leagueAllowsDropIns(team.league_id)) {
        return reply.code(400).send({ error: DROP_IN_LEAGUE_NO_TEAMS_MESSAGE });
      }

      const updateData: Record<string, unknown> = {};
      if (body.name !== undefined) updateData.name = normalizeOptionalName(body.name);

      if (body.divisionId !== undefined) {
        const divisions = await db
          .select({ id: schema.leagueDivisions.id })
          .from(schema.leagueDivisions)
          .where(
            and(
              eq(schema.leagueDivisions.id, body.divisionId),
              eq(schema.leagueDivisions.league_id, team.league_id)
            )
          )
          .limit(1);
        if (divisions.length === 0) {
          return reply.code(400).send({ error: 'Division does not belong to league.' });
        }
        updateData.division_id = body.divisionId;
      }

      if (Object.keys(updateData).length === 0) {
        return reply.code(400).send({ error: 'No updates provided' });
      }

      updateData.updated_at = sql`CURRENT_TIMESTAMP`;
      await db.update(schema.leagueTeams).set(updateData).where(eq(schema.leagueTeams.id, id));

      const updated = await db
        .select()
        .from(schema.leagueTeams)
        .where(eq(schema.leagueTeams.id, id))
        .limit(1);

      const updatedTeam = updated[0];
      return {
        id: updatedTeam.id,
        leagueId: updatedTeam.league_id,
        divisionId: updatedTeam.division_id,
        name: updatedTeam.name,
      };
    }
  );

  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/teams/:teamId',
    {
      schema: {
        tags: ['league-setup'],
        params: teamIdParamsSchema,
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { teamId } = request.params as { teamId: string };
      const id = parseInt(teamId, 10);

      const { db, schema } = getDrizzleDb();
      const teams = await db
        .select({ league_id: schema.leagueTeams.league_id })
        .from(schema.leagueTeams)
        .where(eq(schema.leagueTeams.id, id))
        .limit(1);

      const team = teams[0];
      if (!team) {
        return reply.code(404).send({ error: 'Team not found' });
      }

      if (!member || !(await hasLeagueSetupAccess(member, team.league_id))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      await db.transaction(async (tx) => {
        // Delete games that reference this team (foreign key is RESTRICT, not CASCADE)
        await tx
          .delete(schema.games)
          .where(or(eq(schema.games.team1_id, id), eq(schema.games.team2_id, id)));
        await tx.delete(schema.leagueTeams).where(eq(schema.leagueTeams.id, id));
      });
      return { success: true };
    }
  );

  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/teams/:teamId/roster',
    {
      schema: {
        tags: ['league-setup'],
        params: teamIdParamsSchema,
        response: {
          200: teamRosterResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { teamId } = request.params as { teamId: string };
      const id = parseInt(teamId, 10);
      const { db, schema } = getDrizzleDb();
      const [team] = await db
        .select({ league_id: schema.leagueTeams.league_id })
        .from(schema.leagueTeams)
        .where(eq(schema.leagueTeams.id, id))
        .limit(1);
      if (!team) {
        return reply.code(404).send({ error: 'Team not found.' });
      }
      if (await forbidIfLeagueProcessingHidden(member, team.league_id, reply)) return;

      const roster = (await db
        .select({
          member_id: schema.teamMembers.member_id,
          member_name: schema.members.name,
          role: schema.teamMembers.role,
          is_skip: schema.teamMembers.is_skip,
          is_vice: schema.teamMembers.is_vice,
        })
        .from(schema.teamMembers)
        .innerJoin(schema.members, eq(schema.teamMembers.member_id, schema.members.id))
        .where(eq(schema.teamMembers.team_id, id))
        .orderBy(schema.teamMembers.role)) as {
        member_id: number;
        member_name: string;
        role: string;
        is_skip: number;
        is_vice: number;
      }[];

      return roster.map((entry) => ({
        memberId: entry.member_id,
        name: entry.member_name,
        role: entry.role,
        isSkip: entry.is_skip === 1,
        isVice: entry.is_vice === 1,
      }));
    }
  );

  fastify.put<{ Reply: ApiReply<unknown> }>(
    '/teams/:teamId/roster',
    {
      schema: {
        tags: ['league-setup'],
        params: teamIdParamsSchema,
        body: teamRosterUpdateBodySchema,
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const { teamId } = request.params as { teamId: string };
      const id = parseInt(teamId, 10);

      const body = rosterUpdateSchema.parse(request.body);
      const { db, schema } = getDrizzleDb();

      const teams = await db
        .select({
          id: schema.leagueTeams.id,
          league_id: schema.leagueTeams.league_id,
          name: schema.leagueTeams.name,
          format: schema.leagues.format,
        })
        .from(schema.leagueTeams)
        .innerJoin(schema.leagues, eq(schema.leagueTeams.league_id, schema.leagues.id))
        .where(eq(schema.leagueTeams.id, id))
        .limit(1);

      const team = teams[0];
      if (!team) {
        return reply.code(404).send({ error: 'Team not found' });
      }

      if (!member || !(await hasLeagueSetupAccess(member, team.league_id))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      if (await leagueAllowsDropIns(team.league_id)) {
        return reply.code(400).send({ error: DROP_IN_LEAGUE_NO_TEAMS_MESSAGE });
      }

      try {
        const roster = validateLeagueTeamRoster(team.format, body.members);
        const memberIds = roster.map((entry) => entry.memberId);

        await db.transaction(async (tx: DrizzleTx) => {
          const existingMembers = (await tx
            .select({ id: schema.members.id, name: schema.members.name })
            .from(schema.members)
            .where(inArray(schema.members.id, memberIds))) as { id: number; name: string }[];

          if (existingMembers.length !== memberIds.length) {
            throw new Error('One or more roster members do not exist.');
          }

          await ensureRosterMembership(tx, schema, team.league_id, memberIds);

          const conflicts = await tx
            .select({
              member_id: schema.teamMembers.member_id,
              team_id: schema.teamMembers.team_id,
            })
            .from(schema.teamMembers)
            .innerJoin(schema.leagueTeams, eq(schema.teamMembers.team_id, schema.leagueTeams.id))
            .where(
              and(
                eq(schema.leagueTeams.league_id, team.league_id),
                inArray(schema.teamMembers.member_id, memberIds),
                ne(schema.teamMembers.team_id, id)
              )
            );

          if (conflicts.length > 0) {
            throw new Error('One or more members already belong to another team in this league.');
          }

          await tx.delete(schema.teamMembers).where(eq(schema.teamMembers.team_id, id));

          if (roster.length > 0) {
            await tx.insert(schema.teamMembers).values(
              roster.map((entry) => ({
                team_id: id,
                member_id: entry.memberId,
                role: entry.role,
                is_skip: entry.isSkip ? 1 : 0,
                is_vice: entry.isVice ? 1 : 0,
              }))
            );
          }

          if (!team.name || team.name.trim().length === 0) {
            const memberNameMap = new Map<number, string>(
              existingMembers.map((entry) => [entry.id, entry.name])
            );
            const defaultName = computeDefaultTeamName(team.format, roster, memberNameMap);
            if (defaultName) {
              await tx
                .update(schema.leagueTeams)
                .set({ name: defaultName, updated_at: sql`CURRENT_TIMESTAMP` })
                .where(eq(schema.leagueTeams.id, id));
            }
          }
        });
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Invalid roster';
        return reply.code(400).send({ error: message });
      }

      return { success: true };
    }
  );

  // Member search (autocomplete)
  fastify.get<{ Reply: ApiReply<unknown> }>(
    '/members/search',
    {
      schema: {
        tags: ['league-setup'],
        querystring: memberSearchQuerySchemaJson,
        response: {
          200: memberSearchResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const member = request.member;
      if (!member) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }

      const { query, leagueId } = memberSearchQuerySchema.parse(request.query ?? {});

      if (leagueId) {
        if (!(await hasLeagueSetupAccess(member, leagueId))) {
          return reply.code(403).send({ error: 'Forbidden' });
        }
      } else if (!(await hasClubLeagueAdministratorAccess(member))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      const search = `%${query.toLowerCase()}%`;
      const { db, schema } = getDrizzleDb();
      const today = todayDateString();

      const rows = (await db
        .select({
          id: schema.members.id,
          name: schema.members.name,
          email: schema.members.email,
          guardian_email: schema.members.guardian_email,
          date_of_birth: schema.members.date_of_birth,
        })
        .from(schema.members)
        .where(
          and(
            memberHasActiveMembershipCondition(schema, today),
            or(
              sql`LOWER(${schema.members.name}) LIKE ${search}`,
              sql`LOWER(COALESCE(${schema.members.email}, '')) LIKE ${search}`
            )
          )
        )
        .orderBy(schema.members.name, desc(schema.members.id))
        .limit(20)) as { id: number; name: string; email: string | null }[];

      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        ...memberContactEmails(row),
      }));
    }
  );

  // ── Maintenance endpoints ──────────────────────────────────────────

  const leagueIdMaintenanceParamsSchema = {
    type: 'object' as const,
    properties: { id: { type: 'string' as const } },
    required: ['id'] as const,
  };

  // Clear games
  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/maintenance/games',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueIdMaintenanceParamsSchema,
        response: { 200: successResponseSchema },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const leagueId = parseInt((request.params as { id: string }).id, 10);
      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      const { db, schema } = getDrizzleDb();
      await db.transaction(async (tx) => {
        await tx.delete(schema.games).where(eq(schema.games.league_id, leagueId));
      });
      return { success: true };
    }
  );

  // Clear teams (also clears games, team_members, bye requests via cascade)
  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/maintenance/teams',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueIdMaintenanceParamsSchema,
        response: { 200: successResponseSchema },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const leagueId = parseInt((request.params as { id: string }).id, 10);
      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      const { db, schema } = getDrizzleDb();
      await db.transaction(async (tx) => {
        // games reference teams with RESTRICT, so delete games first
        await tx.delete(schema.games).where(eq(schema.games.league_id, leagueId));
        await tx.delete(schema.leagueTeams).where(eq(schema.leagueTeams.league_id, leagueId));
      });
      return { success: true };
    }
  );

  // Clear roster (also clears games, teams, team_members)
  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/maintenance/roster',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueIdMaintenanceParamsSchema,
        response: { 200: successResponseSchema },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const leagueId = parseInt((request.params as { id: string }).id, 10);
      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      const { db, schema } = getDrizzleDb();
      await db.transaction(async (tx) => {
        await tx.delete(schema.games).where(eq(schema.games.league_id, leagueId));
        await tx.delete(schema.leagueTeams).where(eq(schema.leagueTeams.league_id, leagueId));
        await tx.delete(schema.leagueRoster).where(eq(schema.leagueRoster.league_id, leagueId));
      });
      return { success: true };
    }
  );

  // Clear bye requests
  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/maintenance/bye-requests',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueIdMaintenanceParamsSchema,
        response: { 200: successResponseSchema },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const leagueId = parseInt((request.params as { id: string }).id, 10);
      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      const { db, schema } = getDrizzleDb();
      const teamIds = await db
        .select({ id: schema.leagueTeams.id })
        .from(schema.leagueTeams)
        .where(eq(schema.leagueTeams.league_id, leagueId));

      await db.transaction(async (tx) => {
        if (teamIds.length > 0) {
          await tx.delete(schema.teamByeRequests).where(
            inArray(
              schema.teamByeRequests.team_id,
              teamIds.map((t) => t.id)
            )
          );
        }
        await tx
          .update(schema.leagueTeams)
          .set({ prefer_early_draw: 0, prefer_late_draw: 0 })
          .where(eq(schema.leagueTeams.league_id, leagueId));
      });
      return { success: true };
    }
  );

  // Clear divisions (also clears games, teams)
  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/maintenance/divisions',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueIdMaintenanceParamsSchema,
        response: { 200: successResponseSchema },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const leagueId = parseInt((request.params as { id: string }).id, 10);
      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      const { db, schema } = getDrizzleDb();
      await db.transaction(async (tx) => {
        await tx.delete(schema.games).where(eq(schema.games.league_id, leagueId));
        await tx.delete(schema.leagueTeams).where(eq(schema.leagueTeams.league_id, leagueId));
        await tx
          .delete(schema.leagueDivisions)
          .where(eq(schema.leagueDivisions.league_id, leagueId));
      });
      return { success: true };
    }
  );

  // Clear sheet availability
  fastify.delete<{ Reply: ApiReply<unknown> }>(
    '/leagues/:id/maintenance/sheet-availability',
    {
      schema: {
        tags: ['league-setup'],
        params: leagueIdMaintenanceParamsSchema,
        response: { 200: successResponseSchema },
      },
    },
    async (request, reply) => {
      const member = request.member;
      const leagueId = parseInt((request.params as { id: string }).id, 10);
      if (!member || !(await hasLeagueSetupAccess(member, leagueId))) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      const { db, schema } = getDrizzleDb();
      await db
        .delete(schema.drawSheetAvailability)
        .where(eq(schema.drawSheetAvailability.league_id, leagueId));
      return { success: true };
    }
  );
}
