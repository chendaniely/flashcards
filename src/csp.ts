// The Content Security Policy, set in a <meta> tag because GitHub Pages can't send headers (D3, D6).
// GitHub Pages serves every site of an account from one origin, so the policy names the app's own
// path rather than 'self' (council S1): scripts, styles, fonts and the manifest come from it only
// (workers too, plus blob:, below); requests go to it and api.github.com only; images and audio may load from any https
// address (Q&A 5). Deck HTML carries no style attribute (the sanitiser drops them); KaTeX's and the
// SMILES drawing's own style attributes are why style-src-attr allows inline. Changing this is Tier 1.
// worker-src also allows blob:, because write-excel-file zips through fflate's async zip, which
// deflates parts of 160 KB or more in Workers started from blob: URLs. Import starts none: readXlsx
// unzips synchronously and hands the library stored parts. blob: allows any blob: URL the page can
// resolve; what keeps it safe is that only script can start a worker, and script-src is unchanged.
// A worker inherits this policy, so its scripts and requests stay as limited.

/** The site the app is published at: the path every source is scoped to in the built page. */
export const PAGES_SITE = 'https://chendaniely.github.io/flashcards/';

/** The policy for a site: an https path such as PAGES_SITE, the test server's, or "'self'". */
export function contentSecurityPolicy(site: string): string {
  // The trailing slash is load-bearing (without it only that exact path matches), and a space or ';'
  // would add sources or directives: refuse a malformed site at build time rather than ship a broken policy.
  if (site !== "'self'" && !/^https?:\/\/[^\s;,'"]+\/$/.test(site)) throw new Error(`Not a site the policy can name: ${site}`);
  return [
    `default-src ${site}`,
    `script-src ${site}`,
    `style-src-elem ${site}`,
    "style-src-attr 'unsafe-inline'",
    // data: for SVG media (shown from data: URLs, never blob: documents) and KaTeX's inlined fonts.
    `img-src ${site} https: data: blob:`,
    `media-src ${site} https: blob:`,
    `font-src ${site} data:`,
    `connect-src ${site} https://api.github.com`,
    `worker-src ${site} blob:`,
    `manifest-src ${site}`,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

/** A policy as directive → sources, for tests and for anyone reading it. */
export function cspDirectives(policy: string): Map<string, string[]> {
  return new Map(
    policy
      .split(';')
      .map((part) => part.trim().split(/\s+/))
      .filter((words) => words[0])
      .map(([name, ...sources]) => [name, sources]),
  );
}
