import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// App-shell service worker: production builds only, never intercepts /api/*.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* registration is an enhancement; the site works without it */
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
