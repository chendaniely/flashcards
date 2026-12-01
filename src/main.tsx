import { registerSW } from 'virtual:pwa-register';
import { watchAppUpdates } from './ui/appUpdate';
import { startApp } from './ui/start';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

startApp(root);

// The offline install. A new version waits until the banner's Reload is pressed, so a Practice
// session is never dropped by an update.
watchAppUpdates(registerSW);
