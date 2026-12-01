// The app's root: the shared data, the header, any notice that needs a reload, and the page the
// hash route names (a page may load lazily, behind Suspense).
import { Suspense, useEffect } from 'react';
import { AppDataProvider } from './AppData';
import { Header } from './Header';
import { NOTICE_TEXT, reloadForNotice, useNotice, watchForTrouble } from './notices';
import { PAGES } from './pages';
import { useRoute } from './router';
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
          <Suspense fallback={<p className="note">Loading…</p>}>
            <page.Component />
          </Suspense>
        </main>
      </div>
    </AppDataProvider>
  );
}
