import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { theme } from './lib/theme.js';
import App from './App.jsx';

theme.init();

const rootEl = document.getElementById('root');
if (rootEl) {
    createRoot(rootEl).render(
        <React.StrictMode>
            <App />
        </React.StrictMode>
    );
}
