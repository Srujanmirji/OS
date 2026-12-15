import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PortfolioApp } from './PortfolioApp';
import './shell.css';

const container = document.getElementById('root');

if (!container) {
  throw new Error('SRUJAN OS could not find its root element.');
}

createRoot(container).render(
  <StrictMode>
    <PortfolioApp />
  </StrictMode>,
);
