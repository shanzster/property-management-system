import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { startAnalytics } from './services/firebase';
import { registerServiceWorker } from './services/install';
import './index.css';

startAnalytics(); // Firebase Analytics, production only; a no-op when Firebase is not configured
registerServiceWorker(); // installable app: caches the shell in production builds only

// Development only: the "ask Claude" chat box served by bridge.py (see CLAUDE.md, "Messages from the page").
// Vite drops this whole block from the production build, so the live site never loads it.
if (import.meta.env.DEV) {
  const s = document.createElement('script');
  s.src = 'http://127.0.0.1:47900/widget.js';
  s.async = true;
  s.onerror = () => s.remove(); // bridge not running: no box, no error
  document.body.append(s);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
