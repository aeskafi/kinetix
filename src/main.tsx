import React from 'react';
import ReactDOM from 'react-dom/client';
import { bootstrapPlatform } from './platform/bootstrap';
import App from './App';
import './index.css';

// Install Capacitor mobile API adapter only when Electron preload bridge is absent
bootstrapPlatform();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
