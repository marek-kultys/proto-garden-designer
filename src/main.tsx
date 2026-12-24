import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { useStore } from './state/store';
import { applyChrome } from './render/chrome';
import { clearAbandoned } from './state/photoStore';
import { namedPhotos } from './state/projectStorage';
import './styles.css';

// Exposed so the screenshot harness can set up an identical design every run
// instead of trying to drive drag-and-drop, and so a tester can be walked
// through a specific scenario over a call.
//
// It is exposed in every build, not only in development, because the checks run
// against the built app and the single file testers receive — which also means
// anyone who opens the console can rewrite the design. That is deliberate and
// costs nothing in a prototype with no accounts and no network: saved projects
// and site photos are kept in this browser, where the console could reach them
// without any help from here. It is written up in PRODUCT.md under *Known
// trade-offs*, together with what would have to change first if this ever grew
// a login or a server.
declare global {
  interface Window {
    gardenStore: typeof useStore;
  }
}
window.gardenStore = useStore;

const root = document.getElementById('root');
if (root === null) {
  // `index.html` carries the one mount point, and the single-file build inlines
  // that same document. If it is ever missing, the page is blank with nothing
  // in the console to say why — so say why.
  throw new Error('index.html has no #root element to mount the app into');
}

// Before the first render, so the first paint is already the right colour.
applyChrome(document.documentElement);

// Photographs added to a garden that was never saved, from a week or more ago.
const named = namedPhotos();
if (named !== null) void clearAbandoned(named);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
