// The Library: this app's own decks, decks pasted on this device, then each deck repo added here,
// with its decks, their flagged cards, and the files that were skipped (and why).
import { useEffect, useRef, useState, type FormEvent } from 'react';
// paths.ts alone, never the src/convert barrel, which brings the spreadsheet libraries into the main chunk.
import { fileBase } from '../../convert/paths';
import { count, isHeaderLine, nameFromFile, parseDeck } from '../../format';
import { APP_REPO, entryKey, forkOf, isLocalName, localDeckId, MAX_LOCAL_NAME, repoKey, repoName, safeBranch, safeSegments, sameRepo, type RepoRef } from '../../github';
import { progressOf, refreshLogs } from '../../progress';
import { localDeckUrl } from '../../render';
import { clearRemoval, getDeck, isMine, listRepos, markRemoval, putImport, removeDeck, saveRepos, setMine, type LoadedDeck } from '../../store';
import { useAppData } from '../AppData';
import { notify } from '../notices';
import { href, navigate } from '../router';
import { builtinDecks, isBuiltin } from './builtin';
import { covers } from './location';
import { forgetRepo, placesOf, refreshRepo, type RefreshReport } from './refresh';
import { runRefresh, stopRefresh, useRefreshStatus } from './refreshes';
import { DeckProgress } from '../progress/DeckProgress';
import { OrphanedProgress } from '../progress/OrphanedProgress';
import { ProgressReadsContext, type ProgressReads } from '../progress/reads';
import { reviews } from '../progress/words';

const repoLabel = (ref: RepoRef) => `${repoName(ref)}${ref.branch ? ` @ ${ref.branch}` : ''}${ref.folder ? ` · ${ref.folder}/` : ''}`;
const time = (date: Date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
/** A copy of a set of keys with `key` in it or not: for a state update built on the latest state. */
const withKey = (keys: ReadonlySet<string>, key: string, has: boolean): ReadonlySet<string> => {
  const next = new Set(keys);
  if (has) next.add(key);
  else next.delete(key);
  return next;
};

/** "owner/repo", or a github.com address, possibly with /tree/<branch>/<folder>. Refuses . and .. anywhere. */
export function parseRepoInput(text: string): (Pick<RepoRef, 'owner' | 'repo'> & { branch?: string; folder?: string }) | null {
  const trimmed = text.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
  const match = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)(?:\/tree\/([^/]+)(?:\/(.+))?)?$/.exec(trimmed);
  if (!match) return null;
  const [, owner, repo, branch, folder] = match;
  // One segment rule for everything a learner types (simplicity 2), and no ":" in a branch (safeBranch);
  // the owner and repo patterns admit no backslash.
  if (repo === '.' || repo === '..' || (branch !== undefined && !safeBranch(branch)) || (folder !== undefined && !safeSegments(folder))) return null;
  return { owner, repo, ...(branch ? { branch } : {}), ...(folder ? { folder } : {}) };
}

/**
 * The deck in an AI chat's answer: when the text holds exactly one code block fenced by backticks
 * (with or without a language), wherever it sits among the answer's sentences, the text inside it
 * (goal F1). null when it holds none, more than one, or one left open, and when the text's first
 * line starts a deck (front matter, or a header line such as #columns:): that block is a card's code.
 */
export function fencedDeck(text: string): string | null {
  // Both deck readers drop a leading byte-order mark, so the first line is read here as they read it.
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: { start: number; end: number }[] = [];
  let open: { start: number; fence: string } | null = null;
  for (const [index, line] of lines.entries()) {
    if (open) {
      // A block closes at a line of at least as many backticks, and nothing else.
      const close = /^ {0,3}(`{3,})[ \t]*$/.exec(line);
      if (close && close[1].length >= open.fence.length) {
        blocks.push({ start: open.start, end: index });
        open = null;
      }
    } else {
      const opening = /^ {0,3}(`{3,})([^`]*)$/.exec(line);
      if (opening) open = { start: index, fence: opening[1] };
    }
  }
  if (open || blocks.length !== 1) return null;
  const [{ start, end }] = blocks;
  // A deck starts on the text's first line: front matter (a --- line, closed by another before the
  // block), or a table header line. A --- rule or a "## Note:" heading above an answer's block isn't one.
  const first = lines.findIndex((line) => line.trim() !== '');
  const rule = (line: string) => /^---\s*$/.test(line);
  const frontMatter = rule(lines[first]) && lines.slice(first + 1, start).some(rule);
  // A header line as Anki writes it has no space after the #: "# Deck: …" is a heading.
  if (first < start && (frontMatter || (/^#\S/.test(lines[first]) && isHeaderLine(lines[first])))) return null;
  return lines.slice(start + 1, end).join('\n');
}

/** The first of name(1), name(2), … that no deck on this device has. */
async function firstFree(name: (n: number) => string): Promise<string> {
  for (let n = 1; ; n += 1) {
    if (!(await getDeck(localDeckId(name(n))))) return name(n);
  }
}

/** stem + ext, then stem-2 + ext, stem-3 + ext, …: the first no deck on this device has. */
const numbered = (stem: string, ext: string) => firstFree((n) => (n === 1 ? `${stem}${ext}` : `${stem}-${n}${ext}`));

/**
 * A pasted deck's own file name, so a second paste never replaces the first (goal F8): the name
 * typed, else one from the deck's own name, else pasted-1, pasted-2, …; numbered when taken.
 */
function pastedFileName(typed: string, deckName: string | null, ext: string): Promise<string> {
  if (typed) {
    const dot = typed.lastIndexOf('.');
    return dot > 0 ? numbered(typed.slice(0, dot), typed.slice(dot)) : numbered(typed, '');
  }
  const stem = deckName ? fileBase(deckName) : '';
  return stem ? numbered(stem, ext) : firstFree((n) => `pasted-${n}${ext}`);
}

/** A deck's flags, each with its line in the file (S05, S57), and what Practice and Review do about it. */
function Flags({ loaded }: { loaded: LoadedDeck }) {
  if (loaded.flagged.length === 0) return null;
  return (
    <ul className="flagged">
      {loaded.flagged.map((issue) => (
        <li key={issue.message}>{`Flagged: ${issue.message} Practice still studies the deck; Review leaves ${issue.card === undefined ? 'out the clashing directions' : 'the card out'}.`}</li>
      ))}
    </ul>
  );
}

/** Decks, each linked to Study; with `onRemove`, each has a Remove button (the decks on this device; simplicity 11). */
function DeckList({ decks, onRemove }: { decks: LoadedDeck[]; onRemove?(loaded: LoadedDeck): void }) {
  if (decks.length === 0) return <p className="note">No decks yet.</p>;
  return (
    <ul>
      {decks.map((loaded) => (
        <li key={loaded.id}>
          <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
          <span className="note">{` · ${count(loaded.deck.cards.length, 'card')} · ${loaded.path}`}</span>
          <DeckProgress deck={loaded} />
          {onRemove && (
            <>
              {' '}
              <button type="button" className="btn small" onClick={() => onRemove(loaded)}>
                Remove
              </button>
            </>
          )}
          <Flags loaded={loaded} />
        </li>
      ))}
    </ul>
  );
}

function Skipped({ files }: { files: RefreshReport['skipped'] }) {
  if (files.length === 0) return null;
  return (
    <details>
      <summary>{`${files.length} ${files.length === 1 ? 'file' : 'files'} skipped`}</summary>
      <ul className="skipped">
        {files.map((file) => (
          <li key={file.path}>
            <code>{file.path}</code>: {file.reason}
            {file.kept ? ' The last copy that read is kept on this device.' : ''}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What a refresh did, in a sentence or two. */
function reportText(report: RefreshReport): string {
  if (report.large) {
    return `This repo holds ${report.large.files} files that could be decks, ${(report.large.bytes / 1_000_000).toFixed(1)} MB in all, so none was read yet. Remove it and add it again with a folder, or read them all.`;
  }
  const parts = [`Read ${report.fetched} changed deck ${report.fetched === 1 ? 'file' : 'files'}.`];
  if (report.limited) {
    parts.push(`GitHub's hourly limit for this device is used up with ${report.limited.unread} deck ${report.limited.unread === 1 ? 'file' : 'files'} still to read: Refresh again after ${time(report.limited.resetAt)}.`);
  }
  if (report.truncated) parts.push('GitHub listed only part of this very large repo, so no deck was removed.');
  return parts.join(' ');
}

/** What the paste says when a deck was kept at its name between finding the name free and writing. */
const PASTE_CHANGED = 'Nothing was kept on this device: its decks changed after this paste looked at them. Study this deck again to keep it under a name no deck has.';

/** "Paste a deck": a deck's text (from the Guide's photo prompt, say) studied on this device only; `onSaved` runs once it is kept. */
function PasteDeck({ onSaved }: { onSaved(deck: LoadedDeck): Promise<void> }) {
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  // Whether the box shows the code block a pasted answer held, read in place of the whole answer.
  const [fromBlock, setFromBlock] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // A pasted answer holding one code block is read as the deck inside it, and the box shows that
    // deck, so the line a message names is the line in the box (S63, goal F1).
    const block = fencedDeck(text);
    const deckText = block ?? text;
    if (block !== null) {
      setText(block);
      setFromBlock(true);
    }
    // With no name typed, front matter means the block format, and anything else the table format.
    const typed = name.trim();
    const ext = /^\s*---[ \t]*\n/.test(deckText) ? '.md' : '.txt';
    const first = typed || `pasted${ext}`;
    let result = parseDeck(deckText, first);
    if (!result.ok) {
      setErrors(result.errors.map((error) => error.message));
      return;
    }
    setErrors([]);
    const ownName = result.deck.settings.deck !== nameFromFile(first) ? result.deck.settings.deck : null;
    const fileName = await pastedFileName(typed, ownName, ext);
    // Only a name localDeckId's rule takes, so a progress file can carry this deck's reviews back (the
    // Phase 2 end council's security F1).
    if (!isLocalName(fileName)) {
      setErrors([`A file name has at most ${MAX_LOCAL_NAME.toLocaleString('en')} characters, with no \\, control character or mark that turns the text's direction, and no empty, "." or ".." folder in it.`]);
      return;
    }
    // A deck with no name of its own is named after the file it gets.
    if (fileName !== first) result = parseDeck(deckText, fileName);
    if (!result.ok) return;
    const id = localDeckId(fileName);
    const loaded: LoadedDeck = { id, repo: null, path: fileName, url: localDeckUrl(id, fileName), sha: null, deck: result.deck, flagged: result.flagged, fetchedAt: new Date().toISOString() };
    // Written only over nothing, checked in the write's own transaction: a deck another tab kept at
    // this name after firstFree found it free stays, and nothing is written (putImport's check, as
    // Replace has it; Task 7a's re-review).
    if ((await putImport([loaded], [])) === 'changed') {
      setErrors([PASTE_CHANGED]);
      return;
    }
    await onSaved(loaded);
  };
  return (
    <form className="panel paste" aria-label="Paste a deck" onSubmit={(event) => void submit(event)}>
      <h3>Paste a deck</h3>
      <p className="note">
        Study a deck's text on this device only: the table an AI chat made from a photo, say. It is kept under the deck's
        name, or as pasted-1, pasted-2 and so on, and never replaces a deck already here. A file name ending .txt, .tsv, .csv
        or .md picks its format.
      </p>
      <label>
        File name
        <input type="text" placeholder="from the deck's name" value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        Deck text
        <textarea
          rows={8}
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setFromBlock(false);
          }}
        />
      </label>
      {(fromBlock || fencedDeck(text) !== null) && (
        <p className="note" role="status">
          The deck is read from the code block in the pasted text, leaving out anything around it.
        </p>
      )}
      <button type="submit" className="btn primary">Study this deck</button>
      {errors.length > 0 && (
        <ul className="note error" role="alert">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function LibraryPage() {
  const { decks, reloadDecks } = useAppData();
  const [repos, setReposState] = useState<RepoRef[] | null>(null);
  // The list as it is now, for a Remove that waited for a refresh: its own click's copy may be stale
  // by then (standards I1).
  const reposNow = useRef<RepoRef[]>([]);
  const setRepos = (next: RepoRef[]) => {
    reposNow.current = next;
    setReposState(next);
  };
  const status = useRefreshStatus();
  const [input, setInput] = useState({ repo: '', branch: '', folder: '' });
  const [formError, setFormError] = useState('');
  const builtin = builtinDecks();
  const local = decks.filter((loaded) => loaded.repo === null);
  // The repos whose progress the learner says is theirs, by repoKey (S55; the Phase 2 Q&A's ruling).
  const [mine, setMineKeys] = useState<ReadonlySet<string>>(() => new Set());
  // The repos whose last change to that box the device refused to keep, by repoKey.
  const [unkept, setUnkept] = useState<ReadonlySet<string>>(() => new Set());
  // The repo each ticked fork was made from ("owner/repo"), by repoKey: a fork carries its parent's
  // review logs, so ticking one warns, never refuses (Phase 2 Q&A R18; Task 9's review, standards I4).
  const [forks, setForks] = useState<ReadonlyMap<string, string>>(() => new Map());

  useEffect(() => {
    let cancelled = false;
    // Storage refused: no repos are kept, and the banner says so.
    const show = (saved: RepoRef[]) => {
      if (cancelled) return;
      reposNow.current = saved;
      setReposState(saved);
    };
    void listRepos().then(show, () => show([]));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all((repos ?? []).map(async (ref) => ((await isMine(ref)) ? repoKey(ref) : null))).then(
      (keys) => {
        if (!cancelled) setMineKeys(new Set(keys.filter((key) => key !== null)));
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [repos]);

  /**
   * "This repo's progress is mine": kept per repo; ticking reads this entry's review logs now (start
   * council goal 2). The box follows the click at once, then shows the answer read back from the
   * device once setMine settles, kept or refused, so it never says what the device didn't keep: an
   * untick refused stays ticked, and says so (S55; Task 9's review, standards I2, spec I1).
   */
  const changeMine = async (ref: RepoRef, next: boolean) => {
    const key = repoKey(ref);
    setMineKeys((keys) => withKey(keys, key, next));
    let kept = true;
    try {
      await setMine(ref, next);
    } catch {
      kept = false;
      notify('storage-failed');
    }
    // Unreadable now too: the answer as the write left it, the new one if it was kept, else the old one.
    const saved = await isMine(ref).catch(() => (kept ? next : !next));
    setMineKeys((keys) => withKey(keys, key, saved));
    setUnkept((keys) => withKey(keys, key, !kept));
    // Each deck's progress line reads the answer again (new deck objects), so an untick never leaves
    // "Commit it as … in place of the one there" over a file without the repo's log (R20; Task 14's
    // review, standards I2, spec I2).
    await reloadDecks();
    if (!(kept && saved)) return;
    // Best effort: GitHub's answer for the repo, which a refresh with no branch typed has read already.
    const parent = await forkOf(ref).catch(() => null);
    if (parent) setForks((known) => new Map(known).set(key, repoName(parent)));
    await refreshLogs(await placesOf(ref).catch(() => []));
    await reloadDecks(); // and again once the logs are read
  };

  /**
   * Refreshes an entry; `first` (Add's save of the list) runs inside it, so Remove can stop that too.
   * `all` reads a large repo whole (reliability 7).
   */
  const refresh = (ref: RepoRef, first?: () => Promise<void>, all = false) =>
    runRefresh(
      entryKey(ref),
      async (signal) => {
        await first?.();
        const report = await refreshRepo(ref, signal, { all });
        // The review logs beside the decks, when the repo's progress is the learner's (start council
        // goal 2): best effort, so it never fails the refresh nor loses its report, the store refusing
        // included (Task 9's review, standards M1).
        if (!signal.aborted) await refreshLogs(await placesOf(ref).catch(() => []));
        return report;
      },
      reloadDecks,
    );

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseRepoInput(input.repo);
    const folder = input.folder.trim().replace(/^\/+|\/+$/g, '');
    if (!parsed || (folder !== '' && !safeSegments(folder))) {
      setFormError('Write the repo as owner/repo, or paste its github.com address.');
      return;
    }
    const typedBranch = input.branch.trim();
    if (typedBranch && !safeBranch(typedBranch)) {
      setFormError('Write the branch as a name like main, without . .., a colon or backslashes.');
      return;
    }
    const ref: RepoRef = { ...parsed, ...(typedBranch ? { branch: typedBranch } : {}), ...(folder ? { folder } : {}) };
    if (sameRepo(parsed, APP_REPO)) {
      setFormError("That is this app's own repo, and its decks are already here, built in.");
      return;
    }
    // One repo, one spelling: ids, media keys and memos keep the repo as written, so a second spelling
    // would store its decks twice (Task 0a standards I2).
    const spelled = reposNow.current.find((known) => sameRepo(known, ref) && repoName(known) !== repoName(ref));
    if (spelled) {
      setFormError(`That repo is in the Library already as ${repoLabel(spelled)}: add it spelled ${repoName(spelled)}.`);
      return;
    }
    if (reposNow.current.some((known) => entryKey(known) === entryKey(ref))) {
      setFormError(`${repoLabel(ref)} is in the Library already.`);
      return;
    }
    setFormError('');
    const next = [...reposNow.current, ref];
    setRepos(next);
    setInput({ repo: '', branch: '', folder: '' });
    await refresh(ref, () => saveRepos(next));
  };

  const remove = async (ref: RepoRef) => {
    // Asks first when the repo's decks hold reviews kept on this device only; they stay, listed under
    // "Progress for decks no longer here" (council R8, in start council goal 1's words).
    const kept = (await Promise.all(decksOf(ref).map((loaded) => progressOf(loaded).catch(() => null)))).reduce((n, p) => n + (p?.kept ?? 0), 0);
    if (
      kept > 0 &&
      !window.confirm(
        `${reviews(kept)} of ${repoLabel(ref)} ${kept === 1 ? 'is' : 'are'} kept on this device only. Remove the repo anyway? ${kept === 1 ? 'It stays' : 'They stay'} on this device, under "Progress for decks no longer here", to export.`,
      )
    ) {
      return;
    }
    setRepos(reposNow.current.filter((known) => entryKey(known) !== entryKey(ref)));
    // One write takes the entry off the saved list and marks it: an app closed from here on finishes
    // this Remove at its next start (finishRemovals), rather than keeping the entry's decks with no
    // entry to remove them (rereview 4a, Minor 2; start council simplicity 7).
    await markRemoval(ref);
    // A refresh of this entry stops before its next write, and Remove waits for it, so no deck it
    // reads comes back once the entry is forgotten. The entries spared are those listed after the
    // wait: one added meanwhile keeps its decks, and one removed meanwhile isn't saved back. The
    // stored list, since this page may have been left and opened again by then (Add saves before
    // it reads); this page's own list when storage is refused (rereview 4a, Minor 1).
    await stopRefresh(entryKey(ref));
    const remaining = await listRepos().catch(() => reposNow.current);
    await forgetRepo(ref, remaining);
    await clearRemoval(ref);
    await reloadDecks();
  };

  const decksOf = (ref: RepoRef) => decks.filter((loaded) => !isBuiltin(loaded) && covers(ref, loaded));
  // Each deck's progress is read once per load of the decks (each load's deck objects are new), shared by every row that shows it (final review, standards M1).
  const [reads] = useState<ProgressReads>(() => new WeakMap());

  const page = (
    <section className="page">
      <h2>Library</h2>
      <p className="note">
        Decks come from GitHub repos. Every file that reads as a deck is listed; other files are skipped, with the reason. Decks
        stay on this device for offline study; Refresh reads what changed. A picture or sound beside a deck is kept the first
        time its card shows.
      </p>

      <form className="panel addrepo" onSubmit={(event) => void add(event)}>
        <label>
          Repo
          <input type="text" placeholder="owner/repo" value={input.repo} onChange={(event) => setInput({ ...input, repo: event.target.value })} />
        </label>
        <label>
          Branch
          <input type="text" placeholder="default" value={input.branch} onChange={(event) => setInput({ ...input, branch: event.target.value })} />
        </label>
        <label>
          Folder
          <input type="text" placeholder="whole repo" value={input.folder} onChange={(event) => setInput({ ...input, folder: event.target.value })} />
        </label>
        <button type="submit" className="btn primary">Add</button>
        {formError && (
          <p className="note error" role="alert">
            {formError}
          </p>
        )}
      </form>

      <article className="panel repo" aria-label={`${repoName(APP_REPO)} decks`}>
        <header>
          <h3>{`${repoName(APP_REPO)} · decks/`}</h3>
          <span className="note">Built in: the Guide's recipes, always here</span>
        </header>
        <DeckList decks={decks.filter(isBuiltin)} />
        <Skipped files={builtin.skipped} />
      </article>

      <PasteDeck
        onSaved={async (loaded) => {
          await reloadDecks();
          navigate(`/study?deck=${encodeURIComponent(loaded.id)}`);
        }}
      />

      {local.length > 0 && (
        <article className="panel repo" aria-label="On this device">
          <header>
            <h3>On this device</h3>
          </header>
          <DeckList decks={local} onRemove={(loaded) => void removeDeck(loaded.id).then(reloadDecks)} />
        </article>
      )}

      {(repos ?? []).map((ref) => {
        const key = entryKey(ref);
        const state = status[key];
        return (
          <article className="panel repo" key={key} aria-label={`${repoLabel(ref)} decks`}>
            <header>
              <h3>{repoLabel(ref)}</h3>
              <span className="row">
                <button type="button" className="btn small" disabled={state?.busy} onClick={() => void refresh(ref)}>
                  {state?.busy ? 'Refreshing…' : 'Refresh'}
                </button>
                <button type="button" className="btn small" onClick={() => void remove(ref)}>
                  Remove
                </button>
              </span>
            </header>
            <label className="opt">
              <input type="checkbox" checked={mine.has(repoKey(ref))} onChange={(event) => void changeMine(ref, event.target.checked)} />
              <span>
                This repo's progress is mine
                <small>
                  Tick only for your own repo: Review then reads the review logs beside its decks as your history. Until sign-in comes,
                  your reviews stay on this device; export them to commit the file yourself.
                </small>
              </span>
            </label>
            {mine.has(repoKey(ref)) && forks.has(repoKey(ref)) && (
              <p className="note">{`This repo is a fork of ${forks.get(repoKey(ref)) ?? ''}; its review logs may be that owner's.`}</p>
            )}
            {unkept.has(repoKey(ref)) && (
              <p className="note error" role="alert">
                That change wasn't kept: this browser refused to save it, so the box shows the answer the device still holds.
              </p>
            )}
            {state && !state.busy && state.error && (
              <p className="note error" role="alert">
                {state.error}
              </p>
            )}
            {state && !state.busy && state.report && (
              <p className="note" role="status">
                {reportText(state.report)}
                {state.report.large && (
                  <>
                    {' '}
                    <button type="button" className="btn small" onClick={() => void refresh(ref, undefined, true)}>
                      Read them all
                    </button>
                  </>
                )}
              </p>
            )}
            <DeckList decks={decksOf(ref)} />
            {state && !state.busy && state.report && <Skipped files={state.report.skipped} />}
          </article>
        );
      })}

      <OrphanedProgress />
    </section>
  );
  return <ProgressReadsContext.Provider value={reads}>{page}</ProgressReadsContext.Provider>;
}
