import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './styles/global.css';
import './styles/print.css';

// Register offline-capable Service Worker for iPhone & Linux PWA installability
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal in restricted preview contexts
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
