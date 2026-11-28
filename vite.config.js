import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the build works from any folder or subpath (GitHub Pages: /drevo-cvetov/)
export default defineConfig({ base: './', plugins: [react()] });
