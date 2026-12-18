import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
    framework: '@storybook/react-vite',
    addons: ['@storybook/addon-vitest'],
    stories: ['../frontend/**/*.stories.tsx'],
    staticDirs: [
        { from: '../static/css', to: '/static/css' },
        { from: '../static/img', to: '/static/img' },
        { from: '../static/vendor/flag-icons', to: '/static/vendor/flag-icons' },
        { from: '../static/vendor/dompurify', to: '/static/vendor/dompurify' },
        { from: '../static/index.html', to: '/static/index.html' },
    ],
    core: { disableTelemetry: true },
};
export default config;
