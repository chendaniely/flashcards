// The Library: this app's own decks, decks pasted on this device, then each deck repo added here,
// with its decks, their flagged cards, and the files that were skipped (and why).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { nameFromFile, parseDeck, validateDeck } from '../../format';
import { APP_REPO, type RepoRef } from '../../github';
import { localDeckUrl } from '../../render';
import { getDeck, listRepos, putDeck, removeDeck, saveRepos, type LoadedDeck } from '../../store';
import { useAppData } from '../AppData';
import { href, navigate } from '../router';
import { builtinDecks, isBuiltin } from './builtin';
import { covers } from './location';
import { errorMessage } from './messages';
import { forgetRepo, refreshRepo, type RefreshReport } from './refresh';

const repoKey = (ref: RepoRef) => `${ref.owner}/${ref.repo}@${ref.branch ?? ''}:${ref.folder ?? ''}`;
const repoLabel = (ref: RepoRef) => `${ref.owner}/${ref.repo}${ref.branch ? ` @ ${ref.branch}` : ''}${ref.folder ? ` · ${ref.folder}/` : ''}`;
const time = (date: Date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** "owner/repo", or a github.com address, possibly with /tree/<branch>/<folder>. Refuses . and .. anywhere. */
export function parseRepoInput(text: string): (Pick<RepoRef, 'owner' | 'repo'> & { branch?: string; folder?: string }) | null {
  const trimmed = text.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
  const match = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)(?:\/tree\/([^/]+)(?:\/(.+))?)?$/.exec(trimmed);
  if (!match) return null;
  const [, owner, repo, branch, folder] = match;
  const dotted = (part: string | undefined) => part !== undefined && part.split('/').some((segment) => segment === '.' || segment === '..' || segment === '');
  if (trimmed.includes('\\') || repo === '.' || repo === '..' || dotted(branch) || dotted(folder)) return null;
  return { owner, repo, ...(branch ? { branch } : {}), ...(folder ? { folder } : {}) };
}

/**
 * The deck in an AI chat's answer: when the text holds exactly one code block fenced by backticks
 * (with or without a language), wherever it sits among the answer's sentences, the text inside it
 * (goal F1). null when it holds none, more than one, or one left open, and when a deck starts
 * before the block (front matter's `---`, or a `#name:` header line): that block is a card's code.
 */
export function fencedDeck(text: string): string | null {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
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
  if (lines.slice(0, start).some((line) => /^---\s*$/.test(line) || /^#[^:\s][^:]*:/.test(line))) return null;
  return lines.slice(start + 1, end).join('\n');
}

/** A file name's stem from a deck's name: letters and digits in any script, other runs as one hyphen. */
function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** The first of name(1), name(2), … that no deck on this device has. */
async function firstFree(name: (n: number) => string): Promise<string> {
  for (let n = 1; ; n += 1) {
    if (!(await getDeck(`local:${name(n)}`))) return name(n);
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
  const stem = deckName ? slug(deckName) : '';
  return stem ? numbered(stem, ext) : firstFree((n) => `pasted-${n}${ext}`);
}

/** A deck's flags, each with its line in the file (S05, S57), and what Practice and Review do about it. */
function Flags({ loaded }: { loaded: LoadedDeck }) {
  // A deck kept before its flags were stored is checked again, without lines.
  const flagged = loaded.flagged ?? validateDeck(loaded.deck).filter((issue) => issue.flag);
  if (flagged.length === 0) return null;
  return (
    <ul className="flagged">
      {flagged.map((issue) => (
        <li key={issue.message}>{`Flagged: ${issue.message} Practice still studies the deck; Review leaves ${issue.card === undefined ? 'out the clashing directions' : 'the card out'}.`}</li>
      ))}
    </ul>
  );
}

function DeckList({ decks }: { decks: LoadedDeck[] }) {
  if (decks.length === 0) return <p className="note">No decks yet.</p>;
  return (
    <ul>
      {decks.map((loaded) => (
        <li key={loaded.id}>
          <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
          <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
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
  const parts = [`Read ${report.fetched} changed deck ${report.fetched === 1 ? 'file' : 'files'}.`];
  if (report.limited) {
    parts.push(`GitHub's hourly limit for this device is used up with ${report.limited.unread} deck ${report.limited.unread === 1 ? 'file' : 'files'} still to read: Refresh again after ${time(report.limited.resetAt)}.`);
  }
  if (report.truncated) parts.push('GitHub listed only part of this very large repo, so no deck was removed.');
  return parts.join(' ');
}

/** "Paste a deck": a deck's text (from the Guide's photo prompt, say) studied on this device only. */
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
    // A deck with no name of its own is named after the file it gets.
    if (fileName !== first) result = parseDeck(deckText, fileName);
    if (!result.ok) return;
    const id = `local:${fileName}`;
    await onSaved({ id, repo: null, path: fileName, url: localDeckUrl(id, fileName), sha: null, deck: result.deck, flagged: result.flagged, fetchedAt: new Date().toISOString() });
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

type Status = { busy: true } | { busy: false; report?: RefreshReport; error?: string };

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
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [input, setInput] = useState({ repo: '', branch: '', folder: '' });
  const [formError, setFormError] = useState('');
  const builtin = builtinDecks();
  const local = decks.filter((loaded) => loaded.repo === null);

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

  /** The refresh under way for each entry, so Remove can stop it and wait for it (council reliability 5). */
  const refreshing = useRef(new Map<string, { controller: AbortController; done: Promise<void> }>());

  /** Refreshes an entry; `first` (Add's save of the list) runs inside it, so Remove can stop that too. */
  const refresh = async (ref: RepoRef, first?: () => Promise<void>) => {
    const key = repoKey(ref);
    const controller = new AbortController();
    const done = (async () => {
      setStatus((current) => ({ ...current, [key]: { busy: true } }));
      try {
        await first?.();
        const report = await refreshRepo(ref, controller.signal);
        setStatus((current) => ({ ...current, [key]: { busy: false, report } }));
      } catch (error) {
        if (controller.signal.aborted) {
          // Removed while refreshing: Remove reloads the decks, and there is nothing to say.
          setStatus((current) => Object.fromEntries(Object.entries(current).filter(([known]) => known !== key)));
          return;
        }
        setStatus((current) => ({ ...current, [key]: { busy: false, error: errorMessage(error) } }));
      }
      await reloadDecks();
    })();
    refreshing.current.set(key, { controller, done });
    try {
      await done;
    } finally {
      if (refreshing.current.get(key)?.done === done) refreshing.current.delete(key);
    }
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseRepoInput(input.repo);
    const folder = input.folder.trim().replace(/^\/+|\/+$/g, '');
    if (!parsed || folder.includes('\\') || folder.split('/').some((segment) => segment === '.' || segment === '..')) {
      setFormError('Write the repo as owner/repo, or paste its github.com address.');
      return;
    }
    const typedBranch = input.branch.trim();
    if (typedBranch && ([...typedBranch].some((char) => char === '\\' || char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || typedBranch.split('/').some((segment) => segment === '.' || segment === '..' || segment === ''))) {
      setFormError('Write the branch as a name like main, without . .. or backslashes.');
      return;
    }
    const ref: RepoRef = { ...parsed, ...(typedBranch ? { branch: typedBranch } : {}), ...(folder ? { folder } : {}) };
    if (`${parsed.owner}/${parsed.repo}`.toLowerCase() === `${APP_REPO.owner}/${APP_REPO.repo}`.toLowerCase()) {
      setFormError("That is this app's own repo, and its decks are already here, built in.");
      return;
    }
    if (reposNow.current.some((known) => repoKey(known) === repoKey(ref))) {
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
    const next = reposNow.current.filter((known) => repoKey(known) !== repoKey(ref));
    setRepos(next);
    await saveRepos(next);
    // A refresh of this entry stops before its next write, and Remove waits for it, so no deck it
    // reads comes back once the entry is forgotten. The entries spared are those listed after the
    // wait: one added meanwhile keeps its decks, and one removed meanwhile isn't saved back.
    const running = refreshing.current.get(repoKey(ref));
    if (running) {
      running.controller.abort();
      await running.done.catch(() => undefined);
    }
    await forgetRepo(ref, reposNow.current);
    await reloadDecks();
  };

  const decksOf = (ref: RepoRef) => decks.filter((loaded) => !isBuiltin(loaded) && covers(ref, loaded));

  return (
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

      <article className="panel repo" aria-label={`${APP_REPO.owner}/${APP_REPO.repo} decks`}>
        <header>
          <h3>{`${APP_REPO.owner}/${APP_REPO.repo} · decks/`}</h3>
          <span className="note">Built in: the Guide's recipes, always here</span>
        </header>
        <DeckList decks={decks.filter(isBuiltin)} />
        <Skipped files={builtin.skipped} />
      </article>

      <PasteDeck
        onSaved={async (loaded) => {
          await putDeck(loaded);
          await reloadDecks();
          navigate(`/study?deck=${encodeURIComponent(loaded.id)}`);
        }}
      />

      {local.length > 0 && (
        <article className="panel repo" aria-label="On this device">
          <header>
            <h3>On this device</h3>
          </header>
          <ul>
            {local.map((loaded) => (
              <li key={loaded.id}>
                <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
                <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path} `}</span>
                <button type="button" className="btn small" onClick={() => void removeDeck(loaded.id).then(reloadDecks)}>
                  Remove
                </button>
                <Flags loaded={loaded} />
              </li>
            ))}
          </ul>
        </article>
      )}

      {(repos ?? []).map((ref) => {
        const key = repoKey(ref);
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
            {state && !state.busy && state.error && (
              <p className="note error" role="alert">
                {state.error}
              </p>
            )}
            {state && !state.busy && state.report && (
              <p className="note" role="status">
                {reportText(state.report)}
              </p>
            )}
            <DeckList decks={decksOf(ref)} />
            {state && !state.busy && state.report && <Skipped files={state.report.skipped} />}
          </article>
        );
      })}
    </section>
  );
}
