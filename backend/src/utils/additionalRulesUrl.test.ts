import { describe, expect, test } from 'bun:test';
import {
  isAcceptableAdditionalRulesUrl,
  normalizeAdditionalRulesUrl,
  storedAdditionalRulesUrl,
} from './additionalRulesUrl.js';

describe('normalizeAdditionalRulesUrl', () => {
  test('clears blank values', () => {
    expect(normalizeAdditionalRulesUrl(null)).toEqual({ url: null });
    expect(normalizeAdditionalRulesUrl('   ')).toEqual({ url: null });
  });

  test('accepts http(s) URLs and site paths', () => {
    expect(normalizeAdditionalRulesUrl(' https://example.com/rules ')).toEqual({
      url: 'https://example.com/rules',
    });
    expect(normalizeAdditionalRulesUrl('http://example.com/rules')).toEqual({
      url: 'http://example.com/rules',
    });
    expect(normalizeAdditionalRulesUrl('/articles/league-rules')).toEqual({
      url: '/articles/league-rules',
    });
  });

  test('rejects unsafe or non-page URLs', () => {
    expect(normalizeAdditionalRulesUrl('javascript:alert(1)')).toEqual({
      error: 'Enter a URL starting with http:// or https://, or a site path starting with /.',
    });
    expect(normalizeAdditionalRulesUrl('//evil.example/rules')).toEqual({
      error: 'Enter a URL starting with http:// or https://, or a site path starting with /.',
    });
    expect(isAcceptableAdditionalRulesUrl('data:text/html,hi')).toBe(false);
    expect(storedAdditionalRulesUrl('javascript:alert(1)')).toBeNull();
  });
});
