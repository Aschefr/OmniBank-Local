import {errorReporter} from './errorReporter';

export const diagnosticsPanel = {
    copyReport(note:string) {return errorReporter.copyReportToClipboard(note);},
    openGitHub(note:string) {return errorReporter.openGitHubIssue(note);},
    refreshPreview(note:string) {return errorReporter.generateMarkdownReport(note);},
    clearLogs() {return errorReporter.clearLogs();},
};
