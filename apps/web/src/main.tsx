import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Single source of truth for brand colours: doori-pilot/brand/tokens.css
import '../../../brand/tokens.css';
import './styles/base.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
