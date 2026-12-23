import { config } from '../config.js';
import { escapeSlackMrkdwn } from './webhookSlackFormat.js';

const DATE_TIME_FIELDS = new Set([
  'registrationStart',
  'registrationCutoff',
  'cancellationCutoff',
  'createdAt',
  'updatedAt',
  'completedAt',
  'startDt',
  'endDt',
]);

const DATE_ONLY_FIELDS = new Set(['eventStartDate', 'eventEndDate']);

const PLACEHOLDER_PATTERN = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;

function fieldName(path: string): string {
  const parts = path.split('.');
  return parts[parts.length - 1] ?? path;
}

function lookupPath(data: Record<string, unknown>, path: string): unknown {
  let current: unknown = data;
  for (const part of path.split('.')) {
    if (typeof current !== 'object' || current === null || Array.isArray(current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function timeZoneAbbreviation(timeZone: string): string {
  if (timeZone === 'America/New_York') return 'ET';
  return timeZone;
}

export function formatSlackDateTime(value: string, timeZone: string = config.timeZone): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const datePart = new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
  const timePart = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  return `${datePart} at ${timePart} ${timeZoneAbbreviation(timeZone)}`;
}

export function formatSlackDate(value: string, timeZone: string = config.timeZone): string | null {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: dateOnly ? 'UTC' : timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function stringifyTemplateValue(path: string, value: unknown, timeZone: string): string {
  if (value == null) return 'Not set';
  if (typeof value === 'string' && value.trim() === '') return 'Not set';

  const name = fieldName(path);
  if (typeof value === 'string' && DATE_TIME_FIELDS.has(name)) {
    return formatSlackDateTime(value, timeZone) ?? 'Not set';
  }
  if (typeof value === 'string' && DATE_ONLY_FIELDS.has(name)) {
    return formatSlackDate(value, timeZone) ?? 'Not set';
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return 'Not set';
  }
}

export function renderSlackTextTemplate(
  template: string,
  data: Record<string, unknown>,
  timeZone: string = config.timeZone,
): string {
  return template.replace(PLACEHOLDER_PATTERN, (_match, path: string) => {
    const rendered = stringifyTemplateValue(path, lookupPath(data, path), timeZone);
    return escapeSlackMrkdwn(rendered);
  });
}

export function buildSlackTextPayload(text: string): { text: string } {
  return { text };
}
