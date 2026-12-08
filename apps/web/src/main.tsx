import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Single source of truth for brand colours: doori-pilot/brand/tokens.css
import '../../../brand/tokens.css';
// Heading font, Arabic subset only (self-hosted, no external request)
import '@fontsource/baloo-bhaijaan-2/arabic-700.css';
import './styles/base.css';
import { App } from './App';
import { ErrorBoundary } from './ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
