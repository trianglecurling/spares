/** Preset key or custom `#RRGGBB` hex for a sheet stone color. */
export const sheetStoneColorSchema = {
  type: 'string',
  minLength: 1,
  maxLength: 32,
  description:
    'Stone color as a preset key (red, yellow, dark_blue, blue, green) or a custom #RRGGBB hex value.',
} as const;

export const sheetSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    sortOrder: { type: 'number' },
    isActive: { type: 'boolean' },
    stoneColor1: sheetStoneColorSchema,
    stoneColor2: sheetStoneColorSchema,
    createdAt: { type: ['string', 'null'] },
    updatedAt: { type: ['string', 'null'] },
  },
  required: [
    'id',
    'name',
    'sortOrder',
    'isActive',
    'stoneColor1',
    'stoneColor2',
    'createdAt',
    'updatedAt',
  ],
} as const;

export const sheetListResponseSchema = {
  type: 'array',
  items: sheetSchema,
} as const;

export const sheetCreateBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    sortOrder: { type: 'number' },
    isActive: { type: 'boolean' },
    stoneColor1: sheetStoneColorSchema,
    stoneColor2: sheetStoneColorSchema,
  },
  required: ['name'],
} as const;

export const sheetUpdateBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    sortOrder: { type: 'number' },
    isActive: { type: 'boolean' },
    stoneColor1: sheetStoneColorSchema,
    stoneColor2: sheetStoneColorSchema,
  },
} as const;

export const divisionSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    leagueId: { type: 'number' },
    name: { type: 'string' },
    sortOrder: { type: 'number' },
    isDefault: { type: 'boolean' },
  },
  required: ['id', 'leagueId', 'name', 'sortOrder', 'isDefault'],
} as const;

export const divisionListResponseSchema = {
  type: 'array',
  items: divisionSchema,
} as const;

export const divisionCreateBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    sortOrder: { type: 'number' },
    isDefault: { type: 'boolean' },
  },
  required: ['name'],
} as const;

export const divisionUpdateBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    sortOrder: { type: 'number' },
    isDefault: { type: 'boolean' },
  },
} as const;

/** Derived registration guarantee label. Same enum as staff QA / registration chips. */
export const leaguePriorityGuaranteeLabelSchema = {
  type: 'string',
  enum: [
    'guaranteed_return',
    'awaiting_roster_entry',
    'guaranteed_fallback',
    'available',
    'temporary_spot_available',
    'waitlisted',
    'play_in_rules_dependent',
    'subject_to_availability',
    'superfluous',
  ],
} as const;

export const rosterPlacementSourceSchema = {
  type: 'string',
  enum: ['league_returner', 'waitlist_add', 'third_league'],
} as const;

export const rosterMemberSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    memberId: { type: 'number' },
    name: { type: 'string' },
    email: { type: ['string', 'null'] },
    parentEmail: { type: ['string', 'null'] },
    assignedTeamId: { type: ['number', 'null'] },
    assignedTeamName: { type: ['string', 'null'] },
    guaranteeLabel: {
      anyOf: [{ type: 'null' }, leaguePriorityGuaranteeLabelSchema],
    },
    priorityRank: { type: ['number', 'null'] },
    placementSource: {
      anyOf: [{ type: 'null' }, rosterPlacementSourceSchema],
    },
    isTemporarySabbaticalFill: { type: 'boolean' },
    totalExperienceYears: { type: ['number', 'null'] },
    clubTenure: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object',
          additionalProperties: false,
          properties: {
            kind: { type: 'string', enum: ['new', 'years'] },
            years: { type: ['number', 'null'] },
          },
          required: ['kind', 'years'],
        },
      ],
    },
    previousSessionName: { type: ['string', 'null'] },
    previousSessionLeagues: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'memberId',
    'name',
    'email',
    'parentEmail',
    'assignedTeamId',
    'assignedTeamName',
    'guaranteeLabel',
    'priorityRank',
    'placementSource',
    'isTemporarySabbaticalFill',
    'totalExperienceYears',
    'clubTenure',
    'previousSessionName',
    'previousSessionLeagues',
  ],
} as const;

export const rosterListResponseSchema = {
  type: 'array',
  items: rosterMemberSchema,
} as const;

export const declaredByotTeamMemberSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    memberId: { type: ['number', 'null'] },
    memberName: { type: ['string', 'null'] },
    pendingName: { type: ['string', 'null'] },
    onLeagueRoster: { type: 'boolean' },
    hasSubmittedRegistration: { type: 'boolean' },
    guaranteeLabel: { ...leaguePriorityGuaranteeLabelSchema, nullable: true },
    priorityRank: { type: ['number', 'null'] },
  },
  required: ['memberId', 'memberName', 'pendingName', 'onLeagueRoster', 'hasSubmittedRegistration'],
} as const;

export const declaredByotTeamSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    createdByMemberId: { type: 'number' },
    createdByName: { type: ['string', 'null'] },
    members: { type: 'array', items: declaredByotTeamMemberSchema },
  },
  required: ['id', 'createdByMemberId', 'createdByName', 'members'],
} as const;

export const declaredByotTeamListResponseSchema = {
  type: 'array',
  items: declaredByotTeamSchema,
} as const;

export const rosterPotentialMemberSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    memberId: { type: 'number' },
    name: { type: 'string' },
    email: { type: ['string', 'null'] },
    parentEmail: { type: ['string', 'null'] },
    guaranteeLabel: {
      anyOf: [{ type: 'null' }, leaguePriorityGuaranteeLabelSchema],
    },
    priorityRank: { type: ['number', 'null'] },
    inTuesdayPlayIn: { type: 'boolean' },
    waitlistPosition: { type: ['number', 'null'] },
    totalExperienceYears: { type: ['number', 'null'] },
    clubTenure: rosterMemberSchema.properties.clubTenure,
    previousSessionName: { type: ['string', 'null'] },
    previousSessionLeagues: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'memberId',
    'name',
    'email',
    'parentEmail',
    'guaranteeLabel',
    'priorityRank',
    'inTuesdayPlayIn',
    'waitlistPosition',
    'totalExperienceYears',
    'clubTenure',
    'previousSessionName',
    'previousSessionLeagues',
  ],
} as const;

export const rosterPotentialsResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    guaranteedFallbacks: { type: 'array', items: rosterPotentialMemberSchema },
    waitlistCandidates: { type: 'array', items: rosterPotentialMemberSchema },
    thirdOrHigherChoices: { type: 'array', items: rosterPotentialMemberSchema },
  },
  required: ['guaranteedFallbacks', 'waitlistCandidates', 'thirdOrHigherChoices'],
} as const;

export const rosterUnassignedResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      memberId: { type: 'number' },
      name: { type: 'string' },
      email: { type: ['string', 'null'] },
      parentEmail: { type: ['string', 'null'] },
    },
    required: ['memberId', 'name', 'email', 'parentEmail'],
  },
} as const;

export const rosterSearchResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      name: { type: 'string' },
      email: { type: ['string', 'null'] },
      parentEmail: { type: ['string', 'null'] },
    },
    required: ['id', 'name', 'email', 'parentEmail'],
  },
} as const;

export const rosterAddBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    memberId: { type: 'number' },
  },
  required: ['memberId'],
} as const;

export const rosterAddResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    leagueId: { type: 'number' },
    memberId: { type: 'number' },
  },
  required: ['id', 'leagueId', 'memberId'],
} as const;

export const rosterSpotTypeBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    isTemporarySabbaticalFill: { type: 'boolean' },
  },
  required: ['isTemporarySabbaticalFill'],
} as const;

export const rosterSpotTypeResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    isTemporarySabbaticalFill: { type: 'boolean' },
  },
  required: ['isTemporarySabbaticalFill'],
} as const;

export const rosterBulkBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    names: { type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1 },
  },
  required: ['names'],
} as const;

export const rosterBulkResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    addedCount: { type: 'number' },
    alreadyOnRosterCount: { type: 'number' },
    matchedCount: { type: 'number' },
    matchedNames: { type: 'array', items: { type: 'string' } },
    unmatched: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          candidates: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'number' },
                name: { type: 'string' },
                email: { type: ['string', 'null'] },
                parentEmail: { type: ['string', 'null'] },
              },
              required: ['id', 'name', 'email', 'parentEmail'],
            },
          },
        },
        required: ['name', 'candidates'],
      },
    },
  },
  required: ['addedCount', 'alreadyOnRosterCount', 'matchedCount', 'matchedNames', 'unmatched'],
} as const;

export const managerListResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      memberId: { type: 'number' },
      name: { type: 'string' },
      email: { type: ['string', 'null'] },
      parentEmail: { type: ['string', 'null'] },
    },
    required: ['memberId', 'name', 'email', 'parentEmail'],
  },
} as const;

export const managerSearchResponseSchema = rosterSearchResponseSchema;

export const managerAddBodySchema = rosterAddBodySchema;

export const managerAddResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: ['number', 'null'] },
    leagueId: { type: 'number' },
    memberId: { type: 'number' },
  },
  required: ['leagueId', 'memberId'],
} as const;

export const teamMemberSchemaJson = {
  type: 'object',
  additionalProperties: false,
  properties: {
    memberId: { type: 'number' },
    role: { type: 'string', enum: ['lead', 'second', 'third', 'fourth', 'player1', 'player2'] },
    isSkip: { type: 'boolean' },
    isVice: { type: 'boolean' },
  },
  required: ['memberId', 'role'],
} as const;

export const teamCreateBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    divisionId: { type: 'number' },
    members: { type: 'array', items: teamMemberSchemaJson },
  },
} as const;

export const teamUpdateBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    divisionId: { type: 'number' },
  },
} as const;

export const teamRosterUpdateBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    members: { type: 'array', items: teamMemberSchemaJson },
  },
  required: ['members'],
} as const;

export const teamRosterEntrySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    memberId: { type: 'number' },
    name: { type: 'string' },
    role: { type: 'string', enum: ['lead', 'second', 'third', 'fourth', 'player1', 'player2'] },
    isSkip: { type: 'boolean' },
    isVice: { type: 'boolean' },
  },
  required: ['memberId', 'name', 'role', 'isSkip', 'isVice'],
} as const;

export const teamRosterResponseSchema = {
  type: 'array',
  items: teamRosterEntrySchema,
} as const;

export const teamSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    leagueId: { type: 'number' },
    divisionId: { type: 'number' },
    divisionName: { type: 'string' },
    name: { type: ['string', 'null'] },
    roster: { type: 'array', items: teamRosterEntrySchema },
  },
  required: ['id', 'leagueId', 'divisionId', 'divisionName', 'name', 'roster'],
} as const;

export const teamListResponseSchema = {
  type: 'array',
  items: teamSchema,
} as const;

export const teamResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    leagueId: { type: 'number' },
    divisionId: { type: 'number' },
    name: { type: ['string', 'null'] },
  },
  required: ['id', 'leagueId', 'divisionId', 'name'],
} as const;

export const memberSearchResponseSchema = rosterSearchResponseSchema;

export const sabbaticalMemberSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    memberId: { type: 'number' },
    partnerMemberId: { type: ['number', 'null'] },
    partnerName: { type: ['string', 'null'] },
    name: { type: 'string' },
    email: { type: ['string', 'null'] },
    parentEmail: { type: ['string', 'null'] },
    status: {
      type: 'string',
      enum: ['active', 'returning', 'staff_overridden'],
    },
    firstSabbaticalStartDate: { type: 'string' },
    staffOverride: { type: 'boolean' },
    staffOverrideReason: { type: ['string', 'null'] },
    sourceRegistrationId: { type: ['number', 'null'] },
    createdAt: { type: ['string', 'null'] },
  },
  required: [
    'id',
    'memberId',
    'name',
    'email',
    'parentEmail',
    'status',
    'firstSabbaticalStartDate',
    'staffOverride',
    'staffOverrideReason',
    'sourceRegistrationId',
    'createdAt',
  ],
} as const;

export const sabbaticalListResponseSchema = {
  type: 'array',
  items: sabbaticalMemberSchema,
} as const;

export const sabbaticalAddBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    memberId: { type: 'number' },
    partnerMemberId: { type: ['number', 'null'] },
    reason: { type: 'string', minLength: 1 },
  },
  required: ['memberId', 'reason'],
} as const;

export const sabbaticalAddResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    leagueId: { type: 'number' },
    memberId: { type: 'number' },
    partnerMemberId: { type: ['number', 'null'] },
  },
  required: ['id', 'leagueId', 'memberId'],
} as const;

export const teamsPublishedBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    teamsPublished: { type: 'boolean' },
  },
  required: ['teamsPublished'],
} as const;

export const teamsPublishedResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    teamsPublished: { type: 'boolean' },
  },
  required: ['teamsPublished'],
} as const;

export const sabbaticalRemoveBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    reason: { type: 'string', minLength: 1 },
  },
  required: ['reason'],
} as const;
