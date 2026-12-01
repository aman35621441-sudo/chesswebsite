import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { ThemeProvider } from '../contexts/ThemeContext';
import { LandingPage } from '../pages/LandingPage';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <LandingPage />
    </ThemeProvider>
  </StrictMode>
);
