/** A deck repo in the Library: owner/repo, with an optional branch and folder. */
export interface RepoRef {
  owner: string;
  repo: string;
  /** The default branch when absent. */
  branch?: string;
  /** A folder inside the repo, e.g. "hsk1"; the whole repo when absent. */
  folder?: string;
}

/** A file in a repo's tree. */
export interface RepoFile {
  /** The path from the repo's root. */
  path: string;
  /** The git blob SHA: it changes exactly when the file's content does. */
  sha: string;
  size: number;
}
