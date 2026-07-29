import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Redirect } = require('../js/redirect.js');

function redirect(overrides = {}) {
  return new Redirect({
    description: 'test rule',
    exampleUrl: 'https://example.com/from/foo',
    includePattern: 'https://example.com/from/*',
    excludePattern: '',
    redirectUrl: 'https://example.org/to/$1',
    patternType: Redirect.WILDCARD,
    processMatches: 'noProcessing',
    appliesTo: ['main_frame'],
    ...overrides
  });
}

describe('Redirect', () => {
  it('matches wildcard patterns and replaces captures', () => {
    const rule = redirect();

    expect(rule.getMatch('https://example.com/from/foo')).toMatchObject({
      isMatch: true,
      redirectTo: 'https://example.org/to/foo'
    });
    expect(rule.getMatch('https://example.com/nope/foo').isMatch).toBe(false);
  });

  it('matches regular expressions and replaces numbered captures', () => {
    const rule = redirect({
      includePattern: '^https://old\\.example/(.*)/(\\d+)$',
      redirectUrl: 'https://new.example/id/$2/path/$1',
      patternType: Redirect.REGEX
    });

    expect(rule.getMatch('https://old.example/posts/123')).toMatchObject({
      isMatch: true,
      redirectTo: 'https://new.example/id/123/path/posts'
    });
  });

  it('honors exclude patterns', () => {
    const rule = redirect({ excludePattern: 'https://example.com/from/private/*' });

    expect(rule.getMatch('https://example.com/from/private/secret')).toMatchObject({
      isMatch: false,
      isExcludeMatch: true
    });
  });

  it('reports disabled matches unless disabled rules are explicitly ignored', () => {
    const rule = redirect({ disabled: true });

    expect(rule.getMatch('https://example.com/from/foo')).toMatchObject({
      isMatch: false,
      isDisabledMatch: true
    });
    expect(rule.getMatch('https://example.com/from/foo', true)).toMatchObject({
      isMatch: true,
      redirectTo: 'https://example.org/to/foo'
    });
  });

  it('defaults request types to main_frame', () => {
    expect(new Redirect({}).appliesTo).toEqual(['main_frame']);
  });

  it('URL-encodes captured matches when requested', () => {
    const rule = redirect({
      includePattern: '^https://example\\.com/search\\?q=(.*)$',
      redirectUrl: 'https://target.example/?q=$1',
      patternType: Redirect.REGEX,
      processMatches: 'urlEncode'
    });

    expect(rule.getMatch('https://example.com/search?q=foo/bar?x=1').redirectTo)
      .toBe('https://target.example/?q=foo%2Fbar%3Fx%3D1');
  });

  it('URL-decodes captured matches when requested', () => {
    const rule = redirect({
      includePattern: '^https://example\\.com/search\\?q=(.*)$',
      redirectUrl: 'https://target.example/$1',
      patternType: Redirect.REGEX,
      processMatches: 'urlDecode'
    });

    expect(rule.getMatch('https://example.com/search?q=foo%2Fbar%3Fx%3D1').redirectTo)
      .toBe('https://target.example/foo/bar?x=1');
  });

  it('double URL-decodes captured matches when requested', () => {
    const rule = redirect({
      includePattern: '^https://example\\.com/search\\?q=(.*)$',
      redirectUrl: 'https://target.example/$1',
      patternType: Redirect.REGEX,
      processMatches: 'doubleUrlDecode'
    });

    expect(rule.getMatch('https://example.com/search?q=foo%252Fbar%253Fx%253D1').redirectTo)
      .toBe('https://target.example/foo/bar?x=1');
  });

  it('base64-decodes captured matches when requested', () => {
    const rule = redirect({
      includePattern: '^https://example\\.com/redirect\\?u=(.*)$',
      redirectUrl: '$1',
      patternType: Redirect.REGEX,
      processMatches: 'base64decode'
    });

    expect(rule.getMatch('https://example.com/redirect?u=aHR0cHM6Ly90YXJnZXQuZXhhbXBsZS8=').redirectTo)
      .toBe('https://target.example/');
  });

  it('validates missing example URLs', () => {
    const rule = redirect({ exampleUrl: '' });

    rule.updateExampleResult();

    expect(rule.error).toBe('No example URL defined.');
    expect(rule.exampleResult).toBe('');
  });

  it('validates invalid include regular expressions', () => {
    const rule = redirect({
      patternType: Redirect.REGEX,
      includePattern: '(',
      exampleUrl: 'https://example.com/'
    });

    rule.updateExampleResult();

    expect(rule.error).toBe('Invalid regular expression in Include pattern.');
  });

  it('validates invalid exclude regular expressions', () => {
    const rule = redirect({
      patternType: Redirect.REGEX,
      includePattern: '.*',
      excludePattern: '(',
      exampleUrl: 'https://example.com/'
    });

    rule.updateExampleResult();

    expect(rule.error).toBe('Invalid regular expression in Exclude pattern.');
  });

  it('validates that at least one request type is selected', () => {
    const rule = redirect({ appliesTo: [], exampleUrl: 'https://example.com/from/foo' });
    rule.appliesTo = [];

    rule.updateExampleResult();

    expect(rule.error).toBe('At least one request type must be chosen.');
  });

  it('validates examples excluded by the exclude pattern', () => {
    const rule = redirect({
      exampleUrl: 'https://example.com/from/private',
      excludePattern: 'https://example.com/from/private'
    });

    rule.updateExampleResult();

    expect(rule.error).toBe('The exclude pattern excludes the example url.');
  });

  it('validates examples not matched by the include pattern', () => {
    const rule = redirect({ exampleUrl: 'https://different.example/' });

    rule.updateExampleResult();

    expect(rule.error).toBe('The include pattern does not match the example url.');
  });

  it('updates exampleResult for valid rules', () => {
    const rule = redirect({ exampleUrl: 'https://example.com/from/foo' });

    rule.updateExampleResult();

    expect(rule.error).toBeNull();
    expect(rule.exampleResult).toBe('https://example.org/to/foo');
  });
});
