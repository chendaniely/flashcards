import type { Issue } from '../../format';

/** Issues as a list. Their messages already say where ("Line 7: …", "Row 7: …"), or need no place. */
export function IssueList({ issues, label, error = false }: { issues: Issue[]; label: string; error?: boolean }) {
  if (issues.length === 0) return null;
  return (
    <ul className={error ? 'note error' : 'note'} aria-label={label}>
      {issues.map((issue, i) => (
        <li key={i}>{issue.message}</li>
      ))}
    </ul>
  );
}
