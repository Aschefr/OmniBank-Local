import { errorReporter } from './errorReporter';
function userNote() { return document.querySelector<HTMLTextAreaElement>('#diag_user_note')?.value || ''; }
// static/js/views/config/config_diagnostics.js
/**
 * Configuration sub-module: Diagnostics & Bug Reporting.
 * Allows users to inspect, preview, and 1-click copy privacy-preserving
 * incident reports for GitHub Issues.
 */

export const diagnosticsPanel = {


    async copyReport() {
        const note = userNote();
        if (errorReporter) {
            await errorReporter.copyReportToClipboard(note);
        }
    },

    async openGitHub() {
        const note = userNote();
        if (errorReporter) {
            await errorReporter.openGitHubIssue(note);
        }
    },

    async togglePreview() {
        const container = document.getElementById('diag_preview_container');
        const toggleText = document.getElementById('diag_preview_toggle_text');
        if (!container) return;
        if (container.style.display === 'none') {
            container.style.display = 'block';
            if (toggleText) toggleText.textContent = window.i18n?.t('config_diag_hide_preview') || 'Masquer l\'aperçu';
            await this.refreshPreview();
        } else {
            container.style.display = 'none';
            if (toggleText) toggleText.textContent = window.i18n?.t('config_diag_preview_btn') || 'Prévisualiser le rapport';
        }
    },

    async refreshPreview() {
        const pre = document.getElementById('diag_preview_content');
        if (!pre || !errorReporter) return;
        pre.textContent = 'Génération en cours...';
        const note = userNote();
        const md = await errorReporter.generateMarkdownReport(note);
        pre.textContent = md;
    },

    async clearLogs() {
        if (errorReporter) {
            await errorReporter.clearLogs();
            const container = document.getElementById('diag_preview_container');
            if (container && container.style.display !== 'none') {
                await this.refreshPreview();
            }
        }
    }
};
