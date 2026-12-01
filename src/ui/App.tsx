// The app's root: the shared data, the header, any notice that needs a reload, and the page the
// hash route names (a page may load lazily, behind Suspense). A page that fails to draw says so,
// with a way out, and the header stays (council reliability 1).
import { Suspense, useEffect } from 'react';
import { ErrorBoundary } from '../render';
import { AppDataProvider } from './AppData';
import { Header } from './Header';
import { NOTICE_TEXT, reloadForNotice, useNotice, watchForTrouble } from './notices';
import { PAGES } from './pages';
import { href, useRoute } from './router';
import './styles.css';

function NoticeBanner() {
  const notice = useNotice();
  if (!notice) return null;
  return (
    <div className="notice" role="alert">
      <span>{NOTICE_TEXT[notice]}</span>
      <button type="button" className="btn small" onClick={() => reloadForNotice(notice)}>
        Reload
      </button>
    </div>
  );
}

function PageFailed() {
  return (
    <section className="page">
      <h2>Something went wrong</h2>
      <p className="note">
        This page couldn't be shown. Go to <a href={href('/library')}>the Library</a>, or reload the page.
      </p>
    </section>
  );
}

export function App() {
  const route = useRoute();
  const page = PAGES.find((candidate) => candidate.path === route.path) ?? PAGES[0];
  useEffect(() => watchForTrouble(), []);
  return (
    <AppDataProvider>
      <div className="wrap">
        <Header current={page.path} />
        <NoticeBanner />
        <main>
          <ErrorBoundary resetKey={`${route.path}?${route.params.toString()}`} fallback={<PageFailed />}>
            <Suspense fallback={<p className="note">Loading…</p>}>
              <page.Component />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </AppDataProvider>
  );
}
