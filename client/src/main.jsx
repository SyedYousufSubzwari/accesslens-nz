import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// Find the empty <div id="root"> in index.html and draw our App inside it.
// StrictMode runs some code twice while we develop, to help catch mistakes.
// It does nothing in the finished build.
createRoot(document.getElementById('root')).render(
    <StrictMode>
        <App />
    </StrictMode>
);