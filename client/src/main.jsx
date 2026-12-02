import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// Find the empty <div id="root"> in index.html and draw the App inside it.
// StrictMode runs some code twice while I am working on it, which helps catch mistakes.
// It does nothing in the finished build, so users never see it.
createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App />
    </StrictMode>
);
