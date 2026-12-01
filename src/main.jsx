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

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
