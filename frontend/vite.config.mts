import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    publicDir: false,
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
        outDir: 'static/js/react',
        license: { fileName: 'LICENSES.md' },
        lib: {
            entry: 'frontend/main.tsx',
            name: 'OmniBankReact',
            formats: ['iife'],
            fileName: () => 'omnibank.js',
        },
    },
});
