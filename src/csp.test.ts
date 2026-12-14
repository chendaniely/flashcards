import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, cspDirectives, PAGES_SITE } from './csp';

const SITE = 'https://chendaniely.github.io/flashcards/';
const csp = cspDirectives(contentSecurityPolicy(SITE));

describe('the Content Security Policy', () => {
  it('S1: scopes the app to its own path on the shared github.io origin, never the whole origin', () => {
    expect(PAGES_SITE).toBe(SITE);
    for (const [name, sources] of csp) expect(sources, name).not.toContain("'self'");
    expect(csp.get('default-src')).toEqual([SITE]);
  });

  it('runs scripts from the site only: no inline script, no eval', () => {
    expect(csp.get('script-src')).toEqual([SITE]);
    expect(csp.get('script-src')).not.toContain("'unsafe-inline'");
    expect(contentSecurityPolicy(SITE)).not.toContain("'unsafe-eval'");
  });

  it('S22: style elements only from the site; inline style attributes only (for KaTeX and SMILES drawings)', () => {
    expect(csp.get('style-src-elem')).toEqual([SITE]);
    expect(csp.get('style-src-attr')).toEqual(["'unsafe-inline'"]);
    expect(csp.get('style-src')).toBeUndefined();
  });

  it('sends requests to the site and api.github.com only', () => {
    expect(csp.get('connect-src')).toEqual([SITE, 'https://api.github.com']);
  });

  it('lets images and audio load from any https address, and from the device', () => {
    expect(csp.get('img-src')).toEqual([SITE, 'https:', 'data:', 'blob:']);
    expect(csp.get('media-src')).toEqual([SITE, 'https:', 'blob:']);
    expect(csp.get('font-src')).toEqual([SITE, 'data:']);
  });

  it("lets workers start from the site and from blob: URLs, as the spreadsheet export's zip code does (Phase 3), never scripts", () => {
    expect(csp.get('worker-src')).toEqual([SITE, 'blob:']);
    expect(csp.get('script-src')).not.toContain('blob:');
    expect(csp.get('manifest-src')).toEqual([SITE]);
  });

  it('has exactly these directives, so adding or dropping one is a decision a test shows', () => {
    expect([...csp.keys()]).toEqual([
      'default-src',
      'script-src',
      'style-src-elem',
      'style-src-attr',
      'img-src',
      'media-src',
      'font-src',
      'connect-src',
      'worker-src',
      'manifest-src',
      'frame-src',
      'object-src',
      'base-uri',
      'form-action',
    ]);
  });

  it('S22: allows no frames, plugins, base element or form posts, and no wildcard host', () => {
    expect(csp.get('frame-src')).toEqual(["'none'"]);
    expect(csp.get('object-src')).toEqual(["'none'"]);
    expect(csp.get('base-uri')).toEqual(["'none'"]);
    expect(csp.get('form-action')).toEqual(["'none'"]);
    for (const sources of csp.values()) expect(sources.filter((source) => source.includes('*'))).toEqual([]);
  });

  it('refuses a site that does not end in a slash, or that could add sources or directives', () => {
    expect(() => contentSecurityPolicy('https://chendaniely.github.io/flashcards')).toThrow();
    expect(() => contentSecurityPolicy('https://example.org/; script-src *')).toThrow();
    expect(() => contentSecurityPolicy('')).toThrow();
    expect(contentSecurityPolicy("'self'")).toContain("script-src 'self';");
  });

  it('builds the same policy for another site, such as the test server', () => {
    expect(cspDirectives(contentSecurityPolicy('http://localhost:4173/flashcards/')).get('script-src')).toEqual(['http://localhost:4173/flashcards/']);
  });
});
