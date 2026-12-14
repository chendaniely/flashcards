// Every page and its hash route. The header's nav lists the pages with nav: true, in this order;
// an unknown route shows the first page.
import type { ComponentType } from 'react';
import { AboutPage } from './about/AboutPage';
import { GuidePage } from './guide/GuidePage';
import { ImportExportPage } from './import-export/ImportExportPage';
import { LibraryPage } from './library/LibraryPage';
import { SettingsPage } from './settings/SettingsPage';
import { StudyPage } from './study/StudyPage';

export interface Page {
  path: string;
  label: string;
  nav: boolean;
  /** A component, or a lazy one (`lazy(() => import(…))`): App renders it inside Suspense. */
  Component: ComponentType;
}

export const PAGES: Page[] = [
  { path: '/study', label: 'Study', nav: true, Component: StudyPage },
  { path: '/library', label: 'Library', nav: true, Component: LibraryPage },
  { path: '/import-export', label: 'Import / Export', nav: true, Component: ImportExportPage },
  { path: '/guide', label: 'Guide', nav: true, Component: GuidePage },
  { path: '/settings', label: 'Settings', nav: true, Component: SettingsPage },
  { path: '/about', label: 'About', nav: true, Component: AboutPage },
];
