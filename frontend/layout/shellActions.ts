import type {App} from '../app';
import type {profileSettings} from '../settings/profiles';
import type {backupDownloads} from '../settings/backupDownloads';
import type {importWizard} from '../import/wizard';
import type {ServerConfig} from '../settings/serverConfig';
import type {chatActionControls} from '../chat/actionControls';
import type {licenseManager} from '../settings/licenseManager';
import type {themeManager} from './themeManager';

export interface ShellActions {
    app: App;
    settings: typeof profileSettings & typeof backupDownloads;
    wizard: typeof importWizard;
    server: typeof ServerConfig;
    chat: typeof chatActionControls;
    license: typeof licenseManager;
    theme: typeof themeManager;
}

export function setDisplay(id: string, value: string) {
    const element = document.getElementById(id);
    if (element) element.style.display = value;
}
