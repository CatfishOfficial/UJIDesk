import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/caveat/500.css';
import '@fontsource/caveat/700.css';
import '@fontsource/silkscreen/400.css';
import '@fontsource/stix-two-text/400.css';
import '@fontsource/stix-two-text/400-italic.css';
import './styles/tokens.css';
import './styles/fonts.css';
import './styles/global.css';
import './styles/workspace.css';
import './styles/tools.css';
import './styles/sandbox.css';
import './styles/smooth.css';
import './styles/controls.css';
import './styles/appearance.css';
import './styles/looks.css';
import './styles/links.css';
import './styles/screensaver.css';
import App from './App';
import { AppBoundary } from './components/ui/Boundary';
import { IconSheet } from './dev/IconSheet';
import { registerServiceWorker } from './pwa/register';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {import.meta.env.DEV && location.search.includes('icons') ? <IconSheet /> : <AppBoundary><App /></AppBoundary>}
  </StrictMode>,
);
registerServiceWorker();
