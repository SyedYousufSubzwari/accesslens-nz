import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()], // lets Vite understand React's JSX syntax
    server: {
        port: 5173,
        // While we work, the page runs on port 5173 and the server on 3000.
        // This passes every request that starts with /api on to the server.
        // The browser thinks it is all one site, so the login cookie works without extra setup.
        proxy: {
        '/api': 'http://localhost:3000',
        },
    },
});