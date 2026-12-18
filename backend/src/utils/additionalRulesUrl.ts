const ADDITIONAL_RULES_URL_MAX_LENGTH = 2048;

export type NormalizedAdditionalRulesUrl = { url: string | null } | { error: string };

/** Accepts an absolute http(s) URL or a site path. Empty input clears the setting. */
export function normalizeAdditionalRulesUrl(
  value: string | null | undefined
): NormalizedAdditionalRulesUrl {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return { url: null };
  if (trimmed.length > ADDITIONAL_RULES_URL_MAX_LENGTH) {
    return { error: 'Additional rules URL must be 2048 characters or fewer.' };
  }
  if (!isAcceptableAdditionalRulesUrl(trimmed)) {
    return {
      error: 'Enter a URL starting with http:// or https://, or a site path starting with /.',
    };
  }
  return { url: trimmed };
}

/** Stored value safe to return to clients. Invalid values are treated as unset. */
export function storedAdditionalRulesUrl(value: string | null | undefined): string | null {
  const normalized = normalizeAdditionalRulesUrl(value);
  return 'url' in normalized ? normalized.url : null;
}

export function isAcceptableAdditionalRulesUrl(value: string): boolean {
  if (/[\u0000-\u001F\u007F\s]/.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
