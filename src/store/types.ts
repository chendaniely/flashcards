// A deck as the device keeps it: where it came from, and the deck itself.
import type { Deck, Issue } from '../format';
import type { RepoRef } from '../github';

export interface LoadedDeck {
  /** `${owner}/${repo}@${branch}:${path}`, or `local:${name}` for a deck on this device only. */
  id: string;
  /** null for a deck imported to this device only. */
  repo: RepoRef | null;
  /** The file's path in its repo. */
  path: string;
  /** The deck file's own URL: relative media resolve against it. */
  url: string;
  /** The file's git blob SHA when read from GitHub; null otherwise. */
  sha: string | null;
  /** The relative media the deck names that its repo holds: repo path → blob SHA, from the last refresh. */
  media?: Record<string, string>;
  deck: Deck;
  /**
   * What parseDeck flagged when the file was read (an empty or repeated key, two directions with one
   * start), each message starting "Line N:", for the Library to show. Absent on a deck kept before
   * flags were stored: the Library then checks the deck again, without lines.
   */
  flagged?: Issue[];
  /** When it was read, ISO 8601. */
  fetchedAt: string;
}
