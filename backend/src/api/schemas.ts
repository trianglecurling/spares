export const successResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
  },
  required: ['success'],
} as const;

export const memberProfileResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    email: { type: ['string', 'null'] },
    phone: { type: ['string', 'null'] },
    firstName: { type: ['string', 'null'] },
    lastName: { type: ['string', 'null'] },
    dateOfBirth: { type: ['string', 'null'] },
    mailingAddress: { type: ['string', 'null'] },
    emergencyContactName: { type: ['string', 'null'] },
    emergencyContactPhone: { type: ['string', 'null'] },
    preferredPronouns: { type: ['string', 'null'] },
    usaCurlingCompetitionGender: { type: ['string', 'null'] },
    usaCurlingMembershipOptIn: { type: ['boolean', 'null'] },
    uswcaMembershipOptIn: { type: ['boolean', 'null'] },
    usaCurlingMembershipNumber: { type: ['string', 'null'] },
    guardianFirstName: { type: ['string', 'null'] },
    guardianLastName: { type: ['string', 'null'] },
    guardianEmail: { type: ['string', 'null'] },
    guardianPhone: { type: ['string', 'null'] },
    isMinor: { type: 'boolean' },
    lifetimeMember: { type: 'boolean' },
    isAdmin: { type: 'boolean' },
    isServerAdmin: { type: 'boolean' },
    optedInSms: { type: 'boolean' },
    emailSubscribed: { type: 'boolean' },
    emailVisible: { type: 'boolean' },
    phoneVisible: { type: 'boolean' },
    themePreference: { type: 'string' },
  },
  required: [
    'id',
    'name',
    'email',
    'phone',
    'firstName',
    'lastName',
    'dateOfBirth',
    'mailingAddress',
    'emergencyContactName',
    'emergencyContactPhone',
    'preferredPronouns',
    'usaCurlingCompetitionGender',
    'usaCurlingMembershipOptIn',
    'uswcaMembershipOptIn',
    'usaCurlingMembershipNumber',
    'guardianFirstName',
    'guardianLastName',
    'guardianEmail',
    'guardianPhone',
    'isMinor',
    'isAdmin',
    'isServerAdmin',
    'optedInSms',
    'emailSubscribed',
    'emailVisible',
    'phoneVisible',
    'themePreference',
  ],
} as const;

export const memberPaymentHistoryItemSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    orderToken: { type: 'string' },
    subjectType: {
      type: 'string',
      enum: ['donation', 'membership', 'event_registration', 'curling_registration'],
    },
    description: { type: 'string' },
    amountMinor: { type: 'number' },
    currency: { type: 'string' },
    status: {
      type: 'string',
      enum: ['created', 'pending', 'succeeded', 'failed', 'pending_refund', 'refunded', 'partially_refunded'],
    },
    paidAt: { type: ['string', 'null'] },
    createdAt: { type: 'string' },
  },
  required: [
    'orderToken',
    'subjectType',
    'description',
    'amountMinor',
    'currency',
    'status',
    'paidAt',
    'createdAt',
  ],
} as const;

export const memberPaymentHistoryResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    total: { type: 'number' },
    limit: { type: 'number' },
    offset: { type: 'number' },
    payments: {
      type: 'array',
      items: memberPaymentHistoryItemSchema,
    },
  },
  required: ['total', 'limit', 'offset', 'payments'],
} as const;

export const memberPaymentLineItemSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    description: { type: 'string' },
    amountMinor: { type: 'number' },
  },
  required: ['description', 'amountMinor'],
} as const;

export const memberPaymentRefundSummarySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    amountMinor: { type: 'number' },
    currency: { type: 'string' },
    status: { type: 'string' },
    reason: { type: ['string', 'null'] },
    processedAt: { type: ['string', 'null'] },
    createdAt: { type: 'string' },
  },
  required: ['amountMinor', 'currency', 'status', 'reason', 'processedAt', 'createdAt'],
} as const;

export const memberPaymentContextFieldSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    label: { type: 'string' },
    value: { type: 'string' },
  },
  required: ['label', 'value'],
} as const;

export const memberPaymentDetailSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    orderToken: { type: 'string' },
    subjectType: {
      type: 'string',
      enum: ['donation', 'membership', 'event_registration', 'curling_registration'],
    },
    description: { type: 'string' },
    amountMinor: { type: 'number' },
    currency: { type: 'string' },
    status: {
      type: 'string',
      enum: ['created', 'pending', 'succeeded', 'failed', 'pending_refund', 'refunded', 'partially_refunded'],
    },
    provider: { type: 'string', enum: ['stripe', 'paypal', 'square'] },
    providerReference: { type: ['string', 'null'] },
    paidAt: { type: ['string', 'null'] },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
    lineItems: {
      type: 'array',
      items: memberPaymentLineItemSchema,
    },
    subtotalMinor: { type: ['number', 'null'] },
    discountMinor: { type: ['number', 'null'] },
    totalMinor: { type: ['number', 'null'] },
    refunds: {
      type: 'array',
      items: memberPaymentRefundSummarySchema,
    },
    context: {
      type: 'array',
      items: memberPaymentContextFieldSchema,
    },
  },
  required: [
    'orderToken',
    'subjectType',
    'description',
    'amountMinor',
    'currency',
    'status',
    'provider',
    'providerReference',
    'paidAt',
    'createdAt',
    'updatedAt',
    'lineItems',
    'subtotalMinor',
    'discountMinor',
    'totalMinor',
    'refunds',
    'context',
  ],
} as const;

export const memberSummarySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    firstName: { type: ['string', 'null'] },
    lastName: { type: ['string', 'null'] },
    email: { type: ['string', 'null'] },
    parentEmail: { type: ['string', 'null'] },
    phone: { type: ['string', 'null'] },
    createdAt: { type: ['string', 'null'] },
    lifetimeMember: { type: 'boolean' },
    isAdmin: { type: 'boolean' },
    isServerAdmin: { type: 'boolean' },
    isLeagueAdministratorGlobal: { type: 'boolean' },
    isLastServerAdmin: { type: 'boolean' },
    emailSubscribed: { type: 'boolean' },
    optedInSms: { type: 'boolean' },
    emailVisible: { type: 'boolean' },
    phoneVisible: { type: 'boolean' },
    baselineOtherClubExperienceYears: { type: 'number' },
    baselineClubExperienceYears: { type: 'number' },
    leagues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'number' },
          name: { type: 'string' },
          teamName: { type: ['string', 'null'] },
        },
        required: ['id', 'name', 'teamName'],
      },
    },
  },
  required: [
    'id',
    'name',
    'isAdmin',
    'isServerAdmin',
    'isLeagueAdministratorGlobal',
    'isLastServerAdmin',
    'emailSubscribed',
    'optedInSms',
    'emailVisible',
    'phoneVisible',
  ],
} as const;

export const memberListResponseSchema = {
  type: 'array',
  items: memberSummarySchema,
} as const;

export const memberDirectoryListResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    items: {
      type: 'array',
      items: memberSummarySchema,
    },
    total: { type: 'number' },
    page: { type: 'number' },
    pageSize: { type: 'number' },
  },
  required: ['items', 'total', 'page', 'pageSize'],
} as const;

export const memberCreateResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    email: { type: ['string', 'null'] },
    phone: { type: ['string', 'null'] },
    isAdmin: { type: 'boolean' },
    emailSubscribed: { type: 'boolean' },
    optedInSms: { type: 'boolean' },
  },
  required: [
    'id',
    'name',
    'email',
    'phone',
    'isAdmin',
    'emailSubscribed',
    'optedInSms',
  ],
} as const;

export const bulkCreateResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    count: { type: 'number' },
    ids: { type: 'array', items: { type: 'number' } },
  },
  required: ['success', 'count', 'ids'],
} as const;

export const memberUpdateResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    email: { type: ['string', 'null'] },
    phone: { type: ['string', 'null'] },
    isAdmin: { type: 'boolean' },
    isServerAdmin: { type: 'boolean' },
    emailSubscribed: { type: 'boolean' },
    optedInSms: { type: 'boolean' },
  },
  required: [
    'id',
    'name',
    'email',
    'phone',
    'isAdmin',
    'isServerAdmin',
    'emailSubscribed',
    'optedInSms',
  ],
} as const;

export const bulkDeleteResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    deletedCount: { type: 'number' },
  },
  required: ['success', 'deletedCount'],
} as const;

export const orgRosterMemberSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    firstName: { type: 'string' },
    lastName: { type: 'string' },
    email: { type: ['string', 'null'] },
    usaCurlingOptIn: { type: 'boolean' },
    uswcaOptIn: { type: 'boolean' },
    usaCurlingMembershipNumber: { type: ['string', 'null'] },
    usaCurlingMembershipType: { type: 'string', enum: ['Basic', 'Youth'] },
    usaCurlingFromAnotherClub: { type: 'boolean' },
    missingUsaCurlingNumber: { type: 'boolean' },
  },
  required: [
    'id',
    'name',
    'firstName',
    'lastName',
    'email',
    'usaCurlingOptIn',
    'uswcaOptIn',
    'usaCurlingMembershipNumber',
    'usaCurlingMembershipType',
    'usaCurlingFromAnotherClub',
    'missingUsaCurlingNumber',
  ],
} as const;

export const orgRostersResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    generatedOn: { type: 'string' },
    currentMemberCount: { type: 'number' },
    usaCurlingCount: { type: 'number' },
    uswcaCount: { type: 'number' },
    missingUsaCurlingNumberCount: { type: 'number' },
    lastConfirmationEmailsQueuedAt: { type: ['string', 'null'] },
    lastConfirmationEmailsQueuedCount: { type: ['number', 'null'] },
    lastConfirmationEmailsSkippedNoEmail: { type: ['number', 'null'] },
    lastConfirmationEmailsConfirmByDate: { type: ['string', 'null'] },
    members: { type: 'array', items: orgRosterMemberSchema },
    usaCurlingTsv: { type: 'string' },
    uswcaTsv: { type: 'string' },
  },
  required: [
    'generatedOn',
    'currentMemberCount',
    'usaCurlingCount',
    'uswcaCount',
    'missingUsaCurlingNumberCount',
    'lastConfirmationEmailsQueuedAt',
    'lastConfirmationEmailsQueuedCount',
    'lastConfirmationEmailsSkippedNoEmail',
    'lastConfirmationEmailsConfirmByDate',
    'members',
    'usaCurlingTsv',
    'uswcaTsv',
  ],
} as const;

export const orgRosterConfirmationEmailBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    confirmByDate: { type: 'string', minLength: 1 },
  },
  required: ['confirmByDate'],
} as const;

export const orgRosterConfirmationEmailResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    queued: { type: 'number' },
    skippedNoEmail: { type: 'number' },
  },
  required: ['queued', 'skippedNoEmail'],
} as const;

export const bulkSendWelcomeResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    sent: { type: 'number' },
  },
  required: ['success', 'sent'],
} as const;

export const availabilityResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    canSkip: { type: 'boolean' },
    leagues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          leagueId: { type: 'number' },
          available: { type: 'boolean' },
        },
        required: ['leagueId', 'available'],
      },
    },
  },
  required: ['canSkip', 'leagues'],
} as const;

export const availabilityReminderStatusResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    visible: { type: 'boolean' },
    session: {
      type: ['object', 'null'],
      additionalProperties: false,
      properties: {
        id: { type: 'number' },
        name: { type: 'string' },
      },
      required: ['id', 'name'],
    },
  },
  required: ['visible', 'session'],
} as const;

export const memberAvailabilityResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    canSkip: { type: 'boolean' },
    availableLeagues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          leagueId: { type: 'number' },
          leagueName: { type: 'string' },
          dayOfWeek: { type: 'number' },
        },
        required: ['leagueId', 'leagueName', 'dayOfWeek'],
      },
    },
  },
  required: ['canSkip', 'availableLeagues'],
} as const;

export const memberLeaguesResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      leagueId: { type: 'number' },
      leagueName: { type: 'string' },
      dayOfWeek: { type: 'number' },
      teamId: { type: ['number', 'null'] },
      teamName: { type: ['string', 'null'] },
    },
    required: ['leagueId', 'leagueName', 'dayOfWeek', 'teamId', 'teamName'],
  },
} as const;

export const memberMembershipCardResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    membershipStatus: {
      type: 'object',
      additionalProperties: false,
      properties: {
        kind: {
          type: 'string',
          enum: ['regular', 'social', 'former', 'non_member', 'lifetime'],
        },
        validThrough: { type: ['string', 'null'] },
      },
      required: ['kind', 'validThrough'],
    },
    icePrivilegesValidThrough: { type: ['string', 'null'] },
    pendingRegistrationPayment: { type: 'boolean' },
    clubTenure: {
      type: ['object', 'null'],
      additionalProperties: false,
      properties: {
        kind: { type: 'string', enum: ['new', 'years'] },
        years: { type: ['number', 'null'] },
      },
      required: ['kind', 'years'],
    },
    leagueProcessingActive: { type: 'boolean' },
    session: {
      type: ['object', 'null'],
      additionalProperties: false,
      properties: {
        id: { type: 'number' },
        name: { type: 'string' },
        isUpcoming: { type: 'boolean' },
      },
      required: ['id', 'name', 'isUpcoming'],
    },
    leagues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          leagueId: { type: 'number' },
          leagueName: { type: 'string' },
          participation: {
            type: 'string',
            enum: ['roster', 'sabbatical', 'waitlist', 'pending'],
          },
        },
        required: ['leagueId', 'leagueName', 'participation'],
      },
    },
  },
  required: ['name', 'membershipStatus', 'icePrivilegesValidThrough', 'pendingRegistrationPayment', 'clubTenure', 'session', 'leagues', 'leagueProcessingActive'],
} as const;

export const memberEmergencyContactResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    emergencyContactName: { type: ['string', 'null'] },
    emergencyContactPhone: { type: ['string', 'null'] },
  },
  required: ['emergencyContactName', 'emergencyContactPhone'],
} as const;

export const memberExperienceSummaryResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    totalExperienceYears: { type: 'number' },
  },
  required: ['totalExperienceYears'],
} as const;

export const memberVolunteerCredentialsResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    credentials: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'number' },
          name: { type: 'string' },
          description: { type: ['string', 'null'] },
          expiresAt: { type: ['string', 'null'] },
          systemKey: { type: ['string', 'null'] },
        },
        required: ['id', 'name', 'description', 'expiresAt', 'systemKey'],
      },
    },
  },
  required: ['credentials'],
} as const;

export const memberSeasonMembershipSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    seasonId: { type: 'number' },
    seasonName: { type: 'string' },
    membershipType: {
      type: 'string',
      enum: ['regular', 'social', 'junior_recreational'],
    },
    status: {
      type: 'string',
      enum: ['pending', 'active', 'cancelled', 'refunded', 'expired'],
    },
    startsAt: { type: 'string' },
    endsAt: { type: 'string' },
    sourceRegistrationId: { type: ['number', 'null'] },
  },
  required: [
    'id',
    'seasonId',
    'seasonName',
    'membershipType',
    'status',
    'startsAt',
    'endsAt',
    'sourceRegistrationId',
  ],
} as const;

export const memberSeasonMembershipListResponseSchema = {
  type: 'array',
  items: memberSeasonMembershipSchema,
} as const;

export const createMemberSeasonMembershipBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    seasonId: { type: 'number' },
    membershipType: {
      type: 'string',
      enum: ['regular', 'social', 'junior_recreational'],
    },
  },
  required: ['seasonId', 'membershipType'],
} as const;

export const availabilityMembersResponseSchema = {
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

export const leagueResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    dayOfWeek: { type: 'number' },
    format: { type: 'string', enum: ['teams', 'doubles', 'instructional'] },
    startDate: { type: 'string' },
    endDate: { type: 'string' },
    sessionId: { type: ['number', 'null'] },
    leagueType: { type: 'string', enum: ['standard', 'bring_your_own_team'] },
    capacityType: { type: 'string', enum: ['individual', 'team'] },
    capacityValue: { type: 'number' },
    registrationFeeMinor: { type: 'number' },
    registrationFeeOverrideMinor: { type: ['number', 'null'] },
    requiresClubMembership: { type: 'boolean' },
    minExperienceYears: { type: ['number', 'null'] },
    maxExperienceYears: { type: ['number', 'null'] },
    minAge: { type: ['number', 'null'] },
    maxAge: { type: ['number', 'null'] },
    firstDayOfPlay: { type: ['string', 'null'] },
    lastDayOfPlay: { type: ['string', 'null'] },
    allowsWaitlist: { type: 'boolean' },
    waitlistId: { type: ['number', 'null'] },
    isPlayInBased: { type: 'boolean' },
    isJuniorRecreational: { type: 'boolean' },
    exemptFromReturnQuota: { type: 'boolean' },
    playInSpotCount: { type: 'number' },
    allowsSabbatical: { type: 'boolean' },
    allowsDropIns: { type: 'boolean' },
    dropInFeeMinor: { type: ['number', 'null'] },
    teamsPublished: { type: 'boolean' },
    predecessorLeagueId: { type: ['number', 'null'] },
    successorLeagueId: { type: ['number', 'null'] },
    publicNotes: { type: ['string', 'null'] },
    additionalRulesUrl: { type: ['string', 'null'] },
    teamFormation: { type: 'string', enum: ['coordinator', 'skips_draft'] },
    drawDurationMinutes: { type: 'number' },
    icePrepMinutes: { type: 'array', items: { type: 'number' } },
    drawTimes: { type: 'array', items: { type: 'string' } },
    exceptions: { type: 'array', items: { type: 'string' } },
    extraDraws: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          date: { type: 'string' },
          time: { type: 'string' },
        },
        required: ['date', 'time'],
      },
    },
  },
  required: [
    'id',
    'name',
    'dayOfWeek',
    'format',
    'startDate',
    'endDate',
    'sessionId',
    'leagueType',
    'capacityType',
    'capacityValue',
    'registrationFeeMinor',
    'registrationFeeOverrideMinor',
    'requiresClubMembership',
    'minExperienceYears',
    'maxExperienceYears',
    'minAge',
    'maxAge',
    'firstDayOfPlay',
    'lastDayOfPlay',
    'allowsWaitlist',
    'waitlistId',
    'isPlayInBased',
    'isJuniorRecreational',
    'exemptFromReturnQuota',
    'allowsSabbatical',
    'allowsDropIns',
    'dropInFeeMinor',
    'teamsPublished',
    'predecessorLeagueId',
    'successorLeagueId',
    'publicNotes',
    'additionalRulesUrl',
    'teamFormation',
    'drawDurationMinutes',
    'icePrepMinutes',
    'drawTimes',
    'exceptions',
    'extraDraws',
  ],
} as const;

export const leagueListResponseSchema = {
  type: 'array',
  items: leagueResponseSchema,
} as const;

export const leagueBulkCopyToSessionResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    leagues: { type: 'array', items: leagueResponseSchema },
  },
  required: ['leagues'],
} as const;

export const leagueExportResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    leagues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          dayOfWeek: { type: 'number' },
          format: { type: 'string', enum: ['teams', 'doubles', 'instructional'] },
          startDate: { type: 'string' },
          endDate: { type: 'string' },
          drawDurationMinutes: { type: 'number' },
          icePrepMinutes: { type: 'array', items: { type: 'number' } },
          drawTimes: { type: 'array', items: { type: 'string' } },
          exceptions: { type: 'array', items: { type: 'string' } },
          extraDraws: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                date: { type: 'string' },
                time: { type: 'string' },
              },
              required: ['date', 'time'],
            },
          },
        },
        required: [
          'name',
          'dayOfWeek',
          'format',
          'startDate',
          'endDate',
          'drawDurationMinutes',
          'icePrepMinutes',
          'drawTimes',
          'exceptions',
          'extraDraws',
        ],
      },
    },
  },
  required: ['leagues'],
} as const;

export const leagueImportResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    imported: { type: 'number' },
    leagues: { type: 'array', items: leagueResponseSchema },
  },
  required: ['success', 'imported', 'leagues'],
} as const;

export const registrationSeasonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    startDate: { type: 'string' },
    endDate: { type: 'string' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['id', 'name', 'startDate', 'endDate', 'createdAt', 'updatedAt'],
} as const;

export const registrationSessionSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    seasonId: { type: 'number' },
    name: { type: 'string' },
    startDate: { type: 'string' },
    endDate: { type: 'string' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['id', 'seasonId', 'name', 'startDate', 'endDate', 'createdAt', 'updatedAt'],
} as const;

export const registrationStateTransitionSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    seasonId: { type: 'number' },
    sessionId: { type: 'number' },
    effectiveAt: { type: 'string' },
    state: { type: 'string', enum: ['closed', 'priority', 'open'] },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['id', 'seasonId', 'sessionId', 'effectiveAt', 'state', 'createdAt', 'updatedAt'],
} as const;

export const registrationPriceSettingsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    scope: { type: 'string' },
    regularMembershipFeeDollars: { type: 'number' },
    socialMembershipFeeDollars: { type: 'number' },
    spareOnlyIcePrivilegeFeeDollars: { type: 'number' },
    sabbaticalFeeDollars: { type: 'number' },
    juniorRecreationalFeeDollars: { type: 'number' },
    leagueFeeDollars: { type: 'number' },
    replacementNameTagFeeDollars: { type: 'number' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: [
    'scope',
    'regularMembershipFeeDollars',
    'socialMembershipFeeDollars',
    'spareOnlyIcePrivilegeFeeDollars',
    'sabbaticalFeeDollars',
    'juniorRecreationalFeeDollars',
    'leagueFeeDollars',
    'replacementNameTagFeeDollars',
    'createdAt',
    'updatedAt',
  ],
} as const;

const discountSlotResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    amountType: { type: 'string', enum: ['dollar', 'percent'] },
    value: { type: 'number' },
  },
  required: ['amountType', 'value'],
} as const;

export const registrationDiscountSettingsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    scope: { type: 'string' },
    studentDiscount: discountSlotResponseSchema,
    reciprocalDiscount: discountSlotResponseSchema,
    winterOnlyDiscount: discountSlotResponseSchema,
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: [
    'scope',
    'studentDiscount',
    'reciprocalDiscount',
    'winterOnlyDiscount',
    'createdAt',
    'updatedAt',
  ],
} as const;

export const registrationEarlyAccessSettingsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    enabled: { type: 'boolean' },
    passwordConfigured: { type: 'boolean' },
    earlyAccessPath: { type: 'string' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['enabled', 'passwordConfigured', 'earlyAccessPath', 'createdAt', 'updatedAt'],
} as const;

export const registrationLeagueProcessingSettingsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    enabled: { type: 'boolean' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['enabled', 'createdAt', 'updatedAt'],
} as const;

export const registrationLeagueProcessingBatchPaymentResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    sent: { type: 'number' },
    skipped: { type: 'number' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          registrationId: { type: 'number' },
          error: { type: 'string' },
        },
        required: ['registrationId', 'error'],
      },
    },
  },
  required: ['sent', 'skipped', 'errors'],
} as const;

export const registrationPaymentDeadlineSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    seasonId: { type: 'number' },
    sessionId: { type: 'number' },
    paymentDeadlineAt: { type: 'string' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['id', 'seasonId', 'sessionId', 'paymentDeadlineAt', 'createdAt', 'updatedAt'],
} as const;

export const registrationPaymentDeadlineListResponseSchema = {
  type: 'array',
  items: registrationPaymentDeadlineSchema,
} as const;

export const registrationEarlyAccessStatusSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    available: { type: 'boolean' },
    registrationState: { type: 'string', enum: ['closed', 'priority', 'open'] },
    earlyAccessPath: { type: 'string' },
  },
  required: ['available', 'registrationState', 'earlyAccessPath'],
} as const;

export const registrationEarlyAccessUnlockResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    unlockToken: { type: 'string' },
    expiresAt: { type: 'string' },
  },
  required: ['unlockToken', 'expiresAt'],
} as const;

export const registrationSpecialLinkPublicResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    valid: { type: 'boolean' },
    reason: { type: 'string', enum: ['used', 'invalidated', 'not_found'] },
    email: { type: 'string' },
    allowLeagueRegistration: { type: 'boolean' },
    allowedLeagueIds: { type: 'array', items: { type: 'number' }, nullable: true },
    requiresLogin: { type: 'boolean' },
    seasonId: { type: 'number' },
    sessionId: { type: 'number' },
    seasonName: { type: 'string' },
    sessionName: { type: 'string' },
  },
  required: ['valid'],
} as const;

export const registrationSpecialLinkStaffRowSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    token: { type: 'string' },
    label: { type: ['string', 'null'] },
    email: { type: 'string' },
    allowLeagueRegistration: { type: 'boolean' },
    allowedLeagueIds: { type: 'array', items: { type: 'number' }, nullable: true },
    used: { type: 'boolean' },
    invalidated: { type: 'boolean' },
    usedByRegistrationId: { type: ['number', 'null'] },
    createdAt: { type: 'string' },
    usedAt: { type: ['string', 'null'] },
    registrationUrl: { type: 'string' },
  },
  required: [
    'id',
    'token',
    'label',
    'email',
    'allowLeagueRegistration',
    'allowedLeagueIds',
    'used',
    'invalidated',
    'usedByRegistrationId',
    'createdAt',
    'usedAt',
    'registrationUrl',
  ],
} as const;

export const registrationSpecialLinkStaffListResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    links: { type: 'array', items: registrationSpecialLinkStaffRowSchema },
    leagues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'number' },
          name: { type: 'string' },
        },
        required: ['id', 'name'],
      },
    },
  },
  required: ['links', 'leagues'],
} as const;

export const registrationSeasonListResponseSchema = {
  type: 'array',
  items: registrationSeasonSchema,
} as const;

export const mauticMembershipSyncSeasonResultSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    seasonId: { type: 'number' },
    seasonName: { type: 'string' },
    mauticSegmentId: { type: ['number', 'null'] },
    added: { type: 'number' },
    removed: { type: 'number' },
    errors: { type: 'array', items: { type: 'string' } },
  },
  required: ['seasonId', 'seasonName', 'mauticSegmentId', 'added', 'removed', 'errors'],
} as const;

export const mauticMembershipSyncResultSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    status: { type: 'string', enum: ['success', 'partial', 'error'] },
    seasons: { type: 'array', items: mauticMembershipSyncSeasonResultSchema },
  },
  required: ['status', 'seasons'],
} as const;

export const mauticMembershipSyncStatusResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    configured: { type: 'boolean' },
    seasons: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'number' },
          name: { type: 'string' },
          mauticSegmentId: { type: ['number', 'null'] },
        },
        required: ['id', 'name', 'mauticSegmentId'],
      },
    },
    lastRun: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object',
          additionalProperties: false,
          properties: {
            at: { type: ['string', 'null'] },
            status: { anyOf: [{ type: 'null' }, { type: 'string', enum: ['success', 'partial', 'error'] }] },
            summary: { anyOf: [{ type: 'null' }, mauticMembershipSyncResultSchema] },
            triggeredByMemberId: { type: ['number', 'null'] },
          },
          required: ['at', 'status', 'summary', 'triggeredByMemberId'],
        },
      ],
    },
  },
  required: ['configured', 'seasons', 'lastRun'],
} as const;

export const registrationSessionListResponseSchema = {
  type: 'array',
  items: registrationSessionSchema,
} as const;

export const registrationStateTransitionListResponseSchema = {
  type: 'array',
  items: registrationStateTransitionSchema,
} as const;

export const upcomingGamesResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      date: { type: 'string' },
      time: { type: 'string' },
    },
    required: ['date', 'time'],
  },
} as const;

export const publicConfigResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    disableSms: { type: 'boolean' },
    captureFrontendLogs: { type: 'boolean' },
    dashboardAlertTitle: { type: ['string', 'null'] },
    dashboardAlertBody: { type: ['string', 'null'] },
    dashboardAlertExpiresAt: { type: ['string', 'null'] },
    dashboardAlertVariant: { type: ['string', 'null'] },
    dashboardAlertIcon: { type: ['string', 'null'] },
    timeZone: { type: 'string' },
  },
  required: [
    'disableSms',
    'captureFrontendLogs',
    'dashboardAlertTitle',
    'dashboardAlertBody',
    'dashboardAlertExpiresAt',
    'dashboardAlertVariant',
    'dashboardAlertIcon',
    'timeZone',
  ],
} as const;

export const installStatusResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    configured: { type: 'boolean' },
  },
  required: ['configured'],
} as const;

export const installConfigResponseSchema = {
  oneOf: [
    { type: 'null' },
    {
      type: 'object',
      additionalProperties: false,
      properties: {
        type: { type: 'string', enum: ['sqlite', 'postgres'] },
        sqlite: {
          type: 'object',
          additionalProperties: false,
          properties: {
            path: { type: 'string' },
          },
          required: ['path'],
        },
        postgres: {
          type: 'object',
          additionalProperties: false,
          properties: {
            host: { type: 'string' },
            port: { type: 'number' },
            database: { type: 'string' },
            username: { type: 'string' },
            password: { type: ['string', 'null'] },
            ssl: { type: 'boolean' },
          },
          required: ['host', 'port', 'database', 'username'],
        },
      },
      required: ['type'],
    },
  ],
} as const;

export const captchaResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    token: { type: 'string' },
    question: { type: 'string' },
    expiresAt: { type: 'string' },
  },
  required: ['token', 'question', 'expiresAt'],
} as const;

export const feedbackSubmitResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ok: { type: 'boolean' },
  },
  required: ['ok'],
} as const;

export const feedbackListResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      category: { type: 'string' },
      body: { type: 'string' },
      email: { type: ['string', 'null'] },
      memberId: { type: ['number', 'null'] },
      pagePath: { type: ['string', 'null'] },
      userAgent: { type: ['string', 'null'] },
      createdAt: { type: 'string' },
      memberName: { type: ['string', 'null'] },
      memberEmail: { type: ['string', 'null'] },
    },
    required: ['id', 'category', 'body', 'createdAt'],
  },
} as const;

export const configResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    twilioApiKeySid: { type: ['string', 'null'] },
    twilioApiKeySecret: { type: ['string', 'null'] },
    twilioAccountSid: { type: ['string', 'null'] },
    twilioCampaignSid: { type: ['string', 'null'] },
    azureConnectionString: { type: ['string', 'null'] },
    azureSenderEmail: { type: ['string', 'null'] },
    dashboardAlertTitle: { type: ['string', 'null'] },
    dashboardAlertBody: { type: ['string', 'null'] },
    dashboardAlertExpiresAt: { type: ['string', 'null'] },
    dashboardAlertVariant: { type: ['string', 'null'] },
    dashboardAlertIcon: { type: ['string', 'null'] },
    testMode: { type: 'boolean' },
    disableEmail: { type: 'boolean' },
    disableSms: { type: 'boolean' },
    disableUserLogin: { type: 'boolean' },
    bypassLoginVerification: { type: 'boolean' },
    frontendOtelEnabled: { type: 'boolean' },
    captureFrontendLogs: { type: 'boolean' },
    captureBackendLogs: { type: 'boolean' },
    testCurrentTime: { type: ['string', 'null'] },
    notificationDelaySeconds: { type: 'number' },
    sessionTokenTtlMinutes: { type: 'number' },
    refreshTokenTtlDays: { type: 'number' },
    updatedAt: { type: ['string', 'null'] },
  },
  required: [
    'twilioApiKeySid',
    'twilioApiKeySecret',
    'twilioAccountSid',
    'twilioCampaignSid',
    'azureConnectionString',
    'azureSenderEmail',
    'dashboardAlertTitle',
    'dashboardAlertBody',
    'dashboardAlertExpiresAt',
    'dashboardAlertVariant',
    'dashboardAlertIcon',
    'testMode',
    'disableEmail',
    'disableSms',
    'disableUserLogin',
    'bypassLoginVerification',
    'frontendOtelEnabled',
    'captureFrontendLogs',
    'captureBackendLogs',
    'testCurrentTime',
    'notificationDelaySeconds',
    'sessionTokenTtlMinutes',
    'refreshTokenTtlDays',
    'updatedAt',
  ],
} as const;

export const observabilityResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    rangeDays: { type: 'number' },
    startDate: { type: 'string' },
    endDate: { type: 'string' },
    totals: {
      type: 'object',
      additionalProperties: false,
      properties: {
        membersTotal: { type: 'number' },
        dauToday: { type: 'number' },
        dau7DayAvg: { type: 'number' },
        emailsToday: { type: 'number' },
        emailsSentToday: { type: 'number' },
        emailsLoggedToday: { type: 'number' },
        spareRequestsCreatedToday: { type: 'number' },
        spareRequestsFilledToday: { type: 'number' },
        avgTimeToFillMinutes: { type: ['number', 'null'] },
      },
      required: [
        'membersTotal',
        'dauToday',
        'dau7DayAvg',
        'emailsToday',
        'emailsSentToday',
        'emailsLoggedToday',
        'spareRequestsCreatedToday',
        'spareRequestsFilledToday',
        'avgTimeToFillMinutes',
      ],
    },
    series: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          date: { type: 'string' },
          dau: { type: 'number' },
          emailsSent: { type: 'number' },
          emailsLogged: { type: 'number' },
          smsSent: { type: 'number' },
          smsLogged: { type: 'number' },
          spareRequestsCreated: { type: 'number' },
          spareRequestsFilled: { type: 'number' },
          spareOffersCancelled: { type: 'number' },
          spareRequestsCancelled: { type: 'number' },
          logins: { type: 'number' },
          authCodesRequested: { type: 'number' },
        },
        required: [
          'date',
          'dau',
          'emailsSent',
          'emailsLogged',
          'smsSent',
          'smsLogged',
          'spareRequestsCreated',
          'spareRequestsFilled',
          'spareOffersCancelled',
          'spareRequestsCancelled',
          'logins',
          'authCodesRequested',
        ],
      },
    },
  },
  required: ['rangeDays', 'startDate', 'endDate', 'totals', 'series'],
} as const;

export const testMessageResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    message: { type: 'string' },
  },
  required: ['success', 'message'],
} as const;

export const databaseConfigResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    type: { type: 'string', enum: ['sqlite', 'postgres'] },
    sqlite: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string' },
      },
      required: ['path'],
    },
    postgres: {
      type: 'object',
      additionalProperties: false,
      properties: {
        host: { type: 'string' },
        port: { type: 'number' },
        database: { type: 'string' },
        username: { type: 'string' },
        ssl: { type: 'boolean' },
      },
      required: ['host', 'port', 'database', 'username'],
    },
  },
  required: ['type'],
} as const;

const spareRequestContextPlayersSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      memberId: { type: 'number' },
      name: { type: 'string' },
      role: { type: ['string', 'null'] },
      sparePosition: {
        anyOf: [
          { type: 'string', enum: ['lead', 'second', 'vice', 'skip'] },
          { type: 'null' },
        ],
      },
      isSelf: { type: 'boolean' },
    },
    required: ['memberId', 'name', 'role', 'sparePosition', 'isSelf'],
  },
} as const;

const spareRequestContextGamesSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      date: { type: 'string' },
      time: { type: 'string' },
      opponentName: { type: ['string', 'null'] },
    },
    required: ['id', 'date', 'time', 'opponentName'],
  },
} as const;

export const spareRequestContextResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    leagues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'number' },
          name: { type: 'string' },
          dayOfWeek: { type: 'number' },
          format: { type: 'string' },
          teamId: { type: ['number', 'null'] },
          teamName: { type: ['string', 'null'] },
          players: spareRequestContextPlayersSchema,
          games: spareRequestContextGamesSchema,
          isManager: { type: 'boolean' },
          managedTeams: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'number' },
                name: { type: ['string', 'null'] },
                players: spareRequestContextPlayersSchema,
                games: spareRequestContextGamesSchema,
              },
              required: ['id', 'name', 'players', 'games'],
            },
          },
        },
        required: [
          'id',
          'name',
          'dayOfWeek',
          'format',
          'teamId',
          'teamName',
          'players',
          'games',
          'isManager',
          'managedTeams',
        ],
      },
    },
  },
  required: ['leagues'],
} as const;

export const spareSettingsResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    notificationDelaySeconds: { type: 'number' },
    byePriorityWindowMinutes: { type: 'number' },
    urgentThresholdHours: { type: 'number' },
    reissueCooldownHours: { type: 'number' },
  },
  required: [
    'notificationDelaySeconds',
    'byePriorityWindowMinutes',
    'urgentThresholdHours',
    'reissueCooldownHours',
  ],
} as const;

export const sparesCcResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      requesterName: { type: 'string' },
      requesterEmail: { type: ['string', 'null'] },
      requesterParentEmail: { type: ['string', 'null'] },
      requesterPhone: { type: ['string', 'null'] },
      requestedForName: { type: 'string' },
      gameDate: { type: 'string' },
      gameTime: { type: 'string' },
      leagueName: { type: ['string', 'null'] },
      position: { type: ['string', 'null'] },
      message: { type: ['string', 'null'] },
      requestType: { type: 'string' },
      status: { type: 'string' },
      filledByName: { type: ['string', 'null'] },
      filledAt: { type: ['string', 'null'] },
      createdAt: { type: 'string' },
    },
    required: [
      'id',
      'requesterName',
      'requesterEmail',
      'requesterParentEmail',
      'requesterPhone',
      'requestedForName',
      'gameDate',
      'gameTime',
      'leagueName',
      'position',
      'message',
      'requestType',
      'status',
      'filledByName',
      'filledAt',
      'createdAt',
    ],
  },
} as const;

export const sparesListResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      requesterName: { type: 'string' },
      requesterEmail: { type: ['string', 'null'] },
      requesterParentEmail: { type: ['string', 'null'] },
      requestedForName: { type: 'string' },
      gameDate: { type: 'string' },
      gameTime: { type: 'string' },
      leagueName: { type: ['string', 'null'] },
      position: { type: ['string', 'null'] },
      message: { type: ['string', 'null'] },
      requestType: { type: 'string' },
      inviteStatus: { type: 'string' },
      createdAt: { type: 'string' },
    },
    required: [
      'id',
      'requesterName',
      'requesterEmail',
      'requesterParentEmail',
      'requestedForName',
      'gameDate',
      'gameTime',
      'leagueName',
      'position',
      'message',
      'requestType',
      'createdAt',
    ],
  },
} as const;

export const spareInvitationsResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      memberId: { type: 'number' },
      name: { type: 'string' },
      email: { type: 'string' },
      parentEmail: { type: ['string', 'null'] },
      status: { type: 'string' },
      declinedAt: { type: ['string', 'null'] },
      declineComment: { type: ['string', 'null'] },
      invitedAt: { type: 'string' },
    },
    required: ['memberId', 'name', 'email', 'parentEmail', 'status', 'declinedAt', 'declineComment', 'invitedAt'],
  },
} as const;

export const spareStatusResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    status: { type: 'string' },
    /** True while an open public request is still in the bye-only window for this viewer. */
    inByeWindow: { type: 'boolean' },
    /** When the bye-only window ends, if known. */
    opensToViewerAt: { type: ['string', 'null'] },
  },
  required: ['id', 'status'],
} as const;

export const spareInviteResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    invited: { type: 'number' },
  },
  required: ['success', 'invited'],
} as const;

export const spareMakePublicResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    notificationsSent: { type: 'number' },
    notificationsQueued: { type: 'number' },
    notificationStatus: { type: 'string' },
  },
  required: ['success'],
} as const;

export const spareMyRequestsResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      requestedForName: { type: 'string' },
      requestedForMemberId: { type: ['number', 'null'] },
      gameDate: { type: 'string' },
      gameTime: { type: 'string' },
      leagueName: { type: ['string', 'null'] },
      position: { type: ['string', 'null'] },
      message: { type: ['string', 'null'] },
      requestType: { type: 'string' },
      status: { type: 'string' },
      requesterId: { type: 'number' },
      requesterName: { type: ['string', 'null'] },
      cancelledByName: { type: ['string', 'null'] },
      filledByName: { type: ['string', 'null'] },
      filledByEmail: { type: ['string', 'null'] },
      filledByParentEmail: { type: ['string', 'null'] },
      filledByPhone: { type: ['string', 'null'] },
      filledAt: { type: ['string', 'null'] },
      sparerComment: { type: ['string', 'null'] },
      notificationsSentAt: { type: ['string', 'null'] },
      hadCancellation: { type: 'boolean' },
      invites: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string' },
            status: { type: 'string' },
          },
          required: ['name', 'status'],
        },
      },
      inviteCounts: {
        type: 'object',
        additionalProperties: false,
        properties: {
          total: { type: 'number' },
          pending: { type: 'number' },
          declined: { type: 'number' },
        },
        required: ['total', 'pending', 'declined'],
      },
      createdAt: { type: 'string' },
    },
    required: [
      'id',
      'requestedForName',
      'requestedForMemberId',
      'gameDate',
      'gameTime',
      'leagueName',
      'position',
      'message',
      'requestType',
      'status',
      'requesterId',
      'requesterName',
      'cancelledByName',
      'filledByName',
      'filledByEmail',
      'filledByParentEmail',
      'filledByPhone',
      'filledAt',
      'sparerComment',
      'notificationsSentAt',
      'hadCancellation',
      'createdAt',
    ],
  },
} as const;

export const spareMyRequestsPastResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      requestedForName: { type: 'string' },
      requestedForMemberId: { type: ['number', 'null'] },
      gameDate: { type: 'string' },
      gameTime: { type: 'string' },
      position: { type: ['string', 'null'] },
      message: { type: ['string', 'null'] },
      requestType: { type: 'string' },
      status: { type: 'string' },
      requesterId: { type: 'number' },
      requesterName: { type: ['string', 'null'] },
      cancelledByName: { type: ['string', 'null'] },
      filledByName: { type: ['string', 'null'] },
      filledByEmail: { type: ['string', 'null'] },
      filledByParentEmail: { type: ['string', 'null'] },
      filledByPhone: { type: ['string', 'null'] },
      filledAt: { type: ['string', 'null'] },
      sparerComment: { type: ['string', 'null'] },
      notificationsSentAt: { type: ['string', 'null'] },
      hadCancellation: { type: 'boolean' },
      createdAt: { type: 'string' },
    },
    required: [
      'id',
      'requestedForName',
      'requestedForMemberId',
      'gameDate',
      'gameTime',
      'position',
      'message',
      'requestType',
      'status',
      'requesterId',
      'requesterName',
      'cancelledByName',
      'filledByName',
      'filledByEmail',
      'filledByParentEmail',
      'filledByPhone',
      'filledAt',
      'sparerComment',
      'notificationsSentAt',
      'hadCancellation',
      'createdAt',
    ],
  },
} as const;

export const spareMySparingResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      requesterName: { type: 'string' },
      requesterEmail: { type: ['string', 'null'] },
      requesterParentEmail: { type: ['string', 'null'] },
      requesterPhone: { type: ['string', 'null'] },
      requestedForName: { type: 'string' },
      gameDate: { type: 'string' },
      gameTime: { type: 'string' },
      leagueName: { type: ['string', 'null'] },
      position: { type: ['string', 'null'] },
      message: { type: ['string', 'null'] },
      requestType: { type: 'string' },
      createdAt: { type: 'string' },
    },
    required: [
      'id',
      'requesterName',
      'requesterEmail',
      'requesterParentEmail',
      'requesterPhone',
      'requestedForName',
      'gameDate',
      'gameTime',
      'leagueName',
      'position',
      'message',
      'requestType',
      'createdAt',
    ],
  },
} as const;

export const spareFilledUpcomingResponseSchema = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'number' },
      requesterName: { type: 'string' },
      requestedForName: { type: 'string' },
      gameDate: { type: 'string' },
      gameTime: { type: 'string' },
      leagueName: { type: ['string', 'null'] },
      position: { type: ['string', 'null'] },
      message: { type: ['string', 'null'] },
      requestType: { type: 'string' },
      filledByName: { type: ['string', 'null'] },
      filledAt: { type: ['string', 'null'] },
      createdAt: { type: 'string' },
    },
    required: [
      'id',
      'requesterName',
      'requestedForName',
      'gameDate',
      'gameTime',
      'leagueName',
      'position',
      'message',
      'requestType',
      'filledByName',
      'filledAt',
      'createdAt',
    ],
  },
} as const;

export const spareCreateResponseSchema = {
  oneOf: [
    {
      type: 'object',
      additionalProperties: false,
      properties: {
        duplicate: { type: 'boolean' },
        existingRequest: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'number' },
            leagueName: { type: ['string', 'null'] },
            requestedForName: { type: 'string' },
            gameDate: { type: 'string' },
            gameTime: { type: 'string' },
          },
          required: ['id', 'leagueName', 'requestedForName', 'gameDate', 'gameTime'],
        },
      },
      required: ['duplicate', 'existingRequest'],
    },
    {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'number' },
        success: { type: 'boolean' },
        notificationsSent: { type: 'number' },
      },
      required: ['id', 'success', 'notificationsSent'],
    },
    {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'number' },
        success: { type: 'boolean' },
        notificationsQueued: { type: 'number' },
        notificationStatus: { type: 'string' },
        notificationMode: { type: 'string' },
        message: { type: 'string' },
      },
      required: ['id', 'success', 'notificationsQueued', 'notificationStatus', 'notificationMode'],
    },
  ],
} as const;

export const spareNotificationStatusResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    notificationStatus: { type: ['string', 'null'] },
    totalMembers: { type: 'number' },
    notifiedMembers: { type: 'number' },
    nextNotificationAt: { type: ['string', 'null'] },
    notificationPaused: { type: 'boolean' },
    phases: {
      type: ['object', 'null'],
      additionalProperties: false,
      properties: {
        bye: {
          type: 'object',
          additionalProperties: false,
          properties: {
            total: { type: 'number' },
            notified: { type: 'number' },
          },
          required: ['total', 'notified'],
        },
        general: {
          type: 'object',
          additionalProperties: false,
          properties: {
            total: { type: 'number' },
            notified: { type: 'number' },
            /** Set while the bye window is holding back the general pool. */
            startsAt: { type: ['string', 'null'] },
          },
          required: ['total', 'notified', 'startsAt'],
        },
      },
      required: ['bye', 'general'],
    },
  },
  required: [
    'notificationStatus',
    'totalMembers',
    'notifiedMembers',
    'nextNotificationAt',
    'notificationPaused',
    'phases',
  ],
} as const;

export const governanceOfficerPositionSchema = {
  type: 'string',
  enum: ['president', 'vice_president', 'treasurer', 'secretary'],
} as const;

export const governanceSettingsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    fiscalYearStartMmdd: { type: 'string' },
    boardTurnoverMmdd: { type: 'string' },
  },
  required: ['fiscalYearStartMmdd', 'boardTurnoverMmdd'],
} as const;

export const governanceCommitteeChairSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    memberId: { type: 'number' },
    memberName: { type: 'string' },
    memberEmail: { type: ['string', 'null'] },
    publicEmail: { type: ['string', 'null'] },
    effectivePublicEmail: { type: ['string', 'null'] },
  },
  required: ['id', 'memberId', 'memberName', 'memberEmail', 'publicEmail', 'effectivePublicEmail'],
} as const;

export const governanceCommitteeSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    name: { type: 'string' },
    boardLiaisonBoardMemberId: { type: ['number', 'null'] },
    contactInfo: { type: ['string', 'null'] },
    responsibilities: { type: ['string', 'null'] },
    chairs: {
      type: 'array',
      items: governanceCommitteeChairSchema,
    },
  },
  required: ['id', 'name', 'boardLiaisonBoardMemberId', 'contactInfo', 'responsibilities', 'chairs'],
} as const;

export const governanceBoardMemberSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'number' },
    memberId: { type: 'number' },
    memberName: { type: 'string' },
    memberEmail: { type: ['string', 'null'] },
    publicEmail: { type: ['string', 'null'] },
    effectivePublicEmail: { type: ['string', 'null'] },
    firstFiscalYear: { type: 'number' },
    lastFiscalYear: { type: 'number' },
    manualInactive: { type: 'boolean' },
    derivedActive: { type: 'boolean' },
    isActive: { type: 'boolean' },
    committeeIds: {
      type: 'array',
      items: { type: 'number' },
    },
  },
  required: [
    'id',
    'memberId',
    'memberName',
    'memberEmail',
    'publicEmail',
    'effectivePublicEmail',
    'firstFiscalYear',
    'lastFiscalYear',
    'manualInactive',
    'derivedActive',
    'isActive',
    'committeeIds',
  ],
} as const;

export const governanceOfficerSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    position: governanceOfficerPositionSchema,
    boardMemberId: { type: 'number' },
  },
  required: ['position', 'boardMemberId'],
} as const;

export const governanceSummaryResponseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    today: { type: 'string' },
    currentFiscalYear: { type: 'number' },
    currentBoardYear: { type: 'number' },
    settings: governanceSettingsSchema,
    boardMembers: {
      type: 'array',
      items: governanceBoardMemberSchema,
    },
    officers: {
      type: 'array',
      items: governanceOfficerSchema,
    },
    committees: {
      type: 'array',
      items: governanceCommitteeSchema,
    },
  },
  required: ['today', 'currentFiscalYear', 'currentBoardYear', 'settings', 'boardMembers', 'officers', 'committees'],
} as const;

export const waiversAdminWaiverCandidateSchema = {
  type: 'object',
  additionalProperties: true,
  required: [
    'waiverId',
    'templateId',
    'templateHeader',
    'templateUrl',
    'signedDate',
    'displayName',
    'email',
    'isMinor',
    'minorAge',
    'firstNameMatchScore',
    'fetchError',
  ],
  properties: {
    waiverId: { type: 'string' },
    templateId: { type: ['string', 'null'] },
    templateHeader: { type: ['string', 'null'] },
    templateUrl: { type: ['string', 'null'] },
    signedDate: { type: ['string', 'null'] },
    displayName: { type: ['string', 'null'] },
    email: { type: ['string', 'null'] },
    isMinor: { type: ['boolean', 'null'] },
    minorAge: { type: ['number', 'null'] },
    firstNameMatchScore: { type: 'number' },
    fetchError: { type: ['string', 'null'] },
    detail: {},
  },
} as const;

export const waiversAdminBulkLookupRowSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['lineIndex', 'input', 'searchMode', 'error', 'candidates'],
  properties: {
    lineIndex: { type: 'number' },
    searchMode: { type: 'string', enum: ['last_name', 'skipped'] },
    error: { type: ['string', 'null'] },
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['rawLine', 'firstName', 'lastName', 'email'],
      properties: {
        rawLine: { type: 'string' },
        firstName: { type: ['string', 'null'] },
        lastName: { type: ['string', 'null'] },
        email: { type: ['string', 'null'] },
      },
    },
    candidates: {
      type: 'array',
      items: waiversAdminWaiverCandidateSchema,
    },
  },
} as const;

export const waiversAdminBulkLookupResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['validFrom', 'timeZone', 'startDateUnix', 'rows'],
  properties: {
    validFrom: { type: 'string' },
    timeZone: { type: 'string' },
    startDateUnix: { type: 'number' },
    rows: {
      type: 'array',
      items: waiversAdminBulkLookupRowSchema,
    },
  },
} as const;

export const returningPlayerQaStatusSchema = {
  type: 'string',
  enum: [
    'not_yet_registered',
    'guaranteed_return',
    'guaranteed_fallback',
    'dropped',
    'third_or_higher',
    'sabbatical',
  ],
} as const;

export const staffReturningPlayersQaResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'sessionId',
    'sessionName',
    'registrationState',
    'leagues',
    'league',
    'predecessor',
    'players',
    'counts',
  ],
  properties: {
    sessionId: { type: 'number' },
    sessionName: { type: 'string' },
    registrationState: { type: 'string', enum: ['closed', 'priority', 'open'] },
    leagues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'name', 'dayOfWeek', 'predecessorLeagueId'],
        properties: {
          id: { type: 'number' },
          name: { type: 'string' },
          dayOfWeek: { type: 'number' },
          predecessorLeagueId: { type: ['number', 'null'] },
        },
      },
    },
    league: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'name', 'dayOfWeek'],
          properties: {
            id: { type: 'number' },
            name: { type: 'string' },
            dayOfWeek: { type: 'number' },
          },
        },
      ],
    },
    predecessor: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'name', 'sessionName'],
          properties: {
            id: { type: 'number' },
            name: { type: 'string' },
            sessionName: { type: ['string', 'null'] },
          },
        },
      ],
    },
    players: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'memberId',
          'memberName',
          'memberEmail',
          'parentEmail',
          'isTemporarySabbaticalFill',
          'status',
          'priorityRank',
          'guaranteeLabel',
          'registrationId',
          'registrationStatus',
        ],
        properties: {
          memberId: { type: 'number' },
          memberName: { type: 'string' },
          memberEmail: { type: ['string', 'null'] },
          parentEmail: { type: ['string', 'null'] },
          isTemporarySabbaticalFill: { type: 'boolean' },
          status: returningPlayerQaStatusSchema,
          priorityRank: { type: ['number', 'null'] },
          guaranteeLabel: {
            anyOf: [
              { type: 'null' },
              {
                type: 'string',
                enum: [
                  'guaranteed_return',
                  'awaiting_roster_entry',
                  'guaranteed_fallback',
                  'available',
                  'temporary_spot_available',
                  'waitlisted',
                  'subject_to_availability',
                  'superfluous',
                ],
              },
            ],
          },
          registrationId: { type: ['number', 'null'] },
          registrationStatus: { type: ['string', 'null'] },
        },
      },
    },
    counts: {
      type: 'object',
      additionalProperties: false,
      required: [
        'not_yet_registered',
        'guaranteed_return',
        'guaranteed_fallback',
        'dropped',
        'third_or_higher',
        'sabbatical',
      ],
      properties: {
        not_yet_registered: { type: 'number' },
        guaranteed_return: { type: 'number' },
        guaranteed_fallback: { type: 'number' },
        dropped: { type: 'number' },
        third_or_higher: { type: 'number' },
        sabbatical: { type: 'number' },
      },
    },
  },
} as const;

export const staffReturningMembersQaResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sessionId', 'sessionName', 'predecessorSession', 'previousRosterCount', 'members'],
  properties: {
    sessionId: { type: 'number' },
    sessionName: { type: 'string' },
    predecessorSession: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'name', 'seasonName'],
          properties: {
            id: { type: 'number' },
            name: { type: 'string' },
            seasonName: { type: ['string', 'null'] },
          },
        },
      ],
    },
    previousRosterCount: { type: 'number' },
    members: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['memberId', 'memberName', 'memberEmail', 'parentEmail', 'previousLeagues', 'registrationId', 'registrationStatus'],
        properties: {
          memberId: { type: 'number' },
          memberName: { type: 'string' },
          memberEmail: { type: ['string', 'null'] },
          parentEmail: { type: ['string', 'null'] },
          previousLeagues: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'name', 'dayOfWeek'],
              properties: {
                id: { type: 'number' },
                name: { type: 'string' },
                dayOfWeek: { type: 'number' },
              },
            },
          },
          registrationId: { type: ['number', 'null'] },
          registrationStatus: { type: ['string', 'null'] },
        },
      },
    },
  },
} as const;

export const staffSabbaticalsQaResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sessionId', 'sessionName', 'members'],
  properties: {
    sessionId: { type: 'number' },
    sessionName: { type: 'string' },
    members: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['memberId', 'memberName', 'memberEmail', 'leagues', 'registrationId'],
        properties: {
          memberId: { type: 'number' },
          memberName: { type: 'string' },
          memberEmail: { type: ['string', 'null'] },
          leagues: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'name', 'dayOfWeek'],
              properties: {
                id: { type: 'number' },
                name: { type: 'string' },
                dayOfWeek: { type: 'number' },
              },
            },
          },
          registrationId: { type: 'number' },
        },
      },
    },
  },
} as const;

export const staffRequestedLeaguesQaResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sessionId', 'sessionName', 'members'],
  properties: {
    sessionId: { type: 'number' },
    sessionName: { type: 'string' },
    members: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'memberId',
          'memberName',
          'memberFirstName',
          'memberEmail',
          'parentEmail',
          'registrationId',
          'registrationStatus',
          'requestedLeagueCount',
          'rosteredLeagueCount',
          'requestedLeagues',
          'rosteredLeagues',
        ],
        properties: {
          memberId: { type: 'number' },
          memberName: { type: 'string' },
          memberFirstName: { type: 'string' },
          memberEmail: { type: ['string', 'null'] },
          parentEmail: { type: ['string', 'null'] },
          registrationId: { type: 'number' },
          registrationStatus: { type: 'string' },
          requestedLeagueCount: { type: 'number' },
          rosteredLeagueCount: { type: 'number' },
          requestedLeagues: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'name', 'dayOfWeek', 'priorityRank'],
              properties: {
                id: { type: 'number' },
                name: { type: 'string' },
                dayOfWeek: { type: 'number' },
                priorityRank: { type: 'number' },
              },
            },
          },
          rosteredLeagues: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'name', 'dayOfWeek'],
              properties: {
                id: { type: 'number' },
                name: { type: 'string' },
                dayOfWeek: { type: 'number' },
              },
            },
          },
        },
      },
    },
  },
} as const;

export const staffRegistrationBillingResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sessionId', 'sessionName', 'leagueProcessingActive', 'registrations'],
  properties: {
    sessionId: { type: 'number' },
    sessionName: { type: 'string' },
    leagueProcessingActive: { type: 'boolean' },
    registrations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'registrationId',
          'curlerId',
          'curlerName',
          'curlerEmail',
          'registrationStatus',
          'chargedLeagues',
          'owedLines',
          'owedDiscountLines',
          'owedSubtotalMinor',
          'owedDiscountMinor',
          'owedMinor',
          'paidMinor',
          'balanceMinor',
          'canRequestPayment',
          'canIssueRefund',
        ],
        properties: {
          registrationId: { type: 'number' },
          curlerId: { type: ['number', 'null'] },
          curlerName: { type: 'string' },
          curlerEmail: { type: ['string', 'null'] },
          registrationStatus: { type: 'string' },
          chargedLeagues: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'name'],
              properties: {
                id: { type: 'number' },
                name: { type: 'string' },
              },
            },
          },
          owedLines: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['description', 'amountMinor'],
              properties: {
                description: { type: 'string' },
                amountMinor: { type: 'number' },
                lineType: { type: 'string' },
              },
            },
          },
          owedDiscountLines: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['description', 'amountMinor'],
              properties: {
                description: { type: 'string' },
                amountMinor: { type: 'number' },
                lineType: { type: 'string' },
              },
            },
          },
          owedSubtotalMinor: { type: 'number' },
          owedDiscountMinor: { type: 'number' },
          owedMinor: { type: 'number' },
          paidMinor: { type: 'number' },
          balanceMinor: { type: 'number' },
          canRequestPayment: { type: 'boolean' },
          canIssueRefund: { type: 'boolean' },
        },
      },
    },
  },
} as const;

export const staffRegistrationNameTagsResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sessionId', 'sessionName', 'nameTags'],
  properties: {
    sessionId: { type: 'number' },
    sessionName: { type: 'string' },
    nameTags: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'registrationId',
          'curlerId',
          'curlerName',
          'nameTagName',
          'includePronouns',
          'pronouns',
          'quantity',
          'kind',
        ],
        properties: {
          registrationId: { type: 'number' },
          curlerId: { type: ['number', 'null'] },
          curlerName: { type: 'string' },
          nameTagName: { type: 'string' },
          includePronouns: { type: 'boolean' },
          pronouns: { type: ['string', 'null'] },
          quantity: { type: 'number' },
          kind: { type: 'string', enum: ['new_member', 'paid_replacement'] },
        },
      },
    },
  },
} as const;

export const staffRegistrationRefundResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['registrationId', 'amountRefundedMinor', 'refundIds'],
  properties: {
    registrationId: { type: 'number' },
    amountRefundedMinor: { type: 'number' },
    refundIds: { type: 'array', items: { type: 'number' } },
  },
} as const;

const rosterConfirmationLeagueSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['leagueId', 'leagueName', 'isTemporarySabbaticalFill'],
  properties: {
    leagueId: { type: 'number' },
    leagueName: { type: 'string' },
    isTemporarySabbaticalFill: { type: 'boolean' },
  },
} as const;

const rosterConfirmationLineSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['description', 'amountMinor'],
  properties: {
    description: { type: 'string' },
    amountMinor: { type: 'number' },
  },
} as const;

const rosterConfirmationFinancialAssistanceSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['requestId', 'requestedPercent', 'approvedPercent', 'status'],
  properties: {
    requestId: { type: 'number' },
    requestedPercent: { type: 'number' },
    approvedPercent: { type: ['number', 'null'] },
    status: { type: 'string' },
  },
} as const;

const rosterConfirmationRecipientSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'memberId',
    'memberName',
    'memberEmail',
    'parentEmail',
    'registrationId',
    'leagues',
    'owedLines',
    'owedDiscountLines',
    'owedSubtotalMinor',
    'owedDiscountMinor',
    'owedMinor',
    'paidMinor',
    'balanceMinor',
    'checkoutLines',
    'alreadySent',
    'sentAt',
    'skipReason',
    'canSend',
    'financialAssistance',
    'membershipLabel',
  ],
  properties: {
    memberId: { type: 'number' },
    memberName: { type: 'string' },
    memberEmail: { type: ['string', 'null'] },
    parentEmail: { type: ['string', 'null'] },
    registrationId: { type: ['number', 'null'] },
    leagues: { type: 'array', items: rosterConfirmationLeagueSchema },
    owedLines: { type: 'array', items: rosterConfirmationLineSchema },
    owedDiscountLines: { type: 'array', items: rosterConfirmationLineSchema },
    owedSubtotalMinor: { type: 'number' },
    owedDiscountMinor: { type: 'number' },
    owedMinor: { type: 'number' },
    paidMinor: { type: 'number' },
    balanceMinor: { type: 'number' },
    checkoutLines: { type: 'array', items: rosterConfirmationLineSchema },
    alreadySent: { type: 'boolean' },
    sentAt: { type: ['string', 'null'] },
    skipReason: { type: ['string', 'null'] },
    canSend: { type: 'boolean' },
    financialAssistance: {
      type: ['object', 'null'],
      additionalProperties: false,
      required: rosterConfirmationFinancialAssistanceSchema.required,
      properties: rosterConfirmationFinancialAssistanceSchema.properties,
    },
    membershipLabel: { type: ['string', 'null'] },
  },
} as const;

const rosterConfirmationEmailJobErrorSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['memberId', 'memberName', 'error'],
  properties: {
    memberId: { type: 'number' },
    memberName: { type: 'string' },
    error: { type: 'string' },
  },
} as const;

export const staffRosterConfirmationEmailJobSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'sessionId',
    'status',
    'total',
    'completed',
    'sent',
    'skipped',
    'failed',
    'errors',
    'startedAt',
    'updatedAt',
    'finishedAt',
  ],
  properties: {
    id: { type: 'number' },
    sessionId: { type: 'number' },
    status: { type: 'string', enum: ['running', 'completed', 'failed'] },
    total: { type: 'number' },
    completed: { type: 'number' },
    sent: { type: 'number' },
    skipped: { type: 'number' },
    failed: { type: 'number' },
    errors: { type: 'array', items: rosterConfirmationEmailJobErrorSchema },
    startedAt: { type: 'string' },
    updatedAt: { type: 'string' },
    finishedAt: { type: ['string', 'null'] },
  },
} as const;

export const staffRosterConfirmationEmailListResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sessionId', 'sessionName', 'seasonName', 'leagueProcessingActive', 'recipients', 'sendJob'],
  properties: {
    sessionId: { type: 'number' },
    sessionName: { type: 'string' },
    seasonName: { type: 'string' },
    leagueProcessingActive: { type: 'boolean' },
    recipients: { type: 'array', items: rosterConfirmationRecipientSchema },
    sendJob: {
      type: ['object', 'null'],
      additionalProperties: false,
      required: staffRosterConfirmationEmailJobSchema.required,
      properties: staffRosterConfirmationEmailJobSchema.properties,
    },
  },
} as const;

export const staffRosterConfirmationEmailPreviewResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'sessionId',
    'sessionName',
    'seasonName',
    'leagueProcessingActive',
    'recipient',
    'subject',
    'htmlBody',
    'textBody',
    'paymentLinkPending',
  ],
  properties: {
    sessionId: { type: 'number' },
    sessionName: { type: 'string' },
    seasonName: { type: 'string' },
    leagueProcessingActive: { type: 'boolean' },
    recipient: rosterConfirmationRecipientSchema,
    subject: { type: 'string' },
    htmlBody: { type: 'string' },
    textBody: { type: 'string' },
    paymentLinkPending: { type: 'boolean' },
  },
} as const;

export const staffRosterConfirmationEmailSendResponseSchema = staffRosterConfirmationEmailJobSchema;

export const staffRosterConfirmationEmailSendStatusResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sendJob'],
  properties: {
    sendJob: {
      type: ['object', 'null'],
      additionalProperties: false,
      required: staffRosterConfirmationEmailJobSchema.required,
      properties: staffRosterConfirmationEmailJobSchema.properties,
    },
  },
} as const;

export const staffRequestPaymentResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['outcome', 'registrationId', 'totalDueMinor'],
  properties: {
    outcome: { type: 'string' },
    registrationId: { type: 'number' },
    invoiceId: { type: 'number' },
    checkoutUrl: { type: 'string' },
    orderToken: { type: 'string' },
    totalDueMinor: { type: 'number' },
    deferralReasons: { type: 'array', items: { type: 'string' } },
  },
} as const;
