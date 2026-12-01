// The banner: the app's name and the nav. `header-end` is where later phases add sign-in.
import { PAGES } from './pages';
import { href } from './router';

export function Header({ current }: { current: string }) {
  return (
    <header className="bar">
      <h1 className="brand">
        <a href={href('/study')}>Flashcards</a>
      </h1>
      <nav aria-label="Pages">
        {PAGES.filter((page) => page.nav).map((page) => (
          <a key={page.path} href={href(page.path)} aria-current={page.path === current ? 'page' : undefined}>
            {page.label}
          </a>
        ))}
      </nav>
      <div className="header-end" />
    </header>
  );
}
