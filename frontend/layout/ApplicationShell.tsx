import {BankDialogWorkspace} from '../banking/bankModals';
import {bankActions} from '../main';
import {useSyncExternalStore} from 'react';
import {StartupPresentation} from './StartupPresentation';
import {ApplicationActivity} from './ApplicationActivity';
import {CleanupWorkspace} from '../settings/CleanupWorkspace';
import {RestoreNotice} from '../autopilot/RestoreNotice';
import {NavigationProvider} from './NavigationPresentation';
import {ToastStack} from '../common/ToastStack';
import {RequestProgressBar} from '../common/RequestProgressBar';
import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import type {ShellActions} from './shellActions';
import {OperationAutomationHost} from '../transactions/OperationAutomationHost';
import {OperationDialog} from '../transactions/OperationDialog';
import {operationForm} from '../transactions/formController';
import {ApplicationChrome} from '../layout/ApplicationChrome';
import {PayDialogs} from '../accounts/PayDialogs';
import {ImportExportDialogs} from '../import/ImportExportDialogs';
import {LicenseDialogs} from '../settings/LicenseDialogs';
import {ChangelogDialog} from '../layout/ChangelogDialog';
import {ProfileDialogs} from '../settings/ProfileDialogs';
import {OfflineDemoBanner, ServerDialog} from '../settings/ServerDialog';
import {LockScreen} from '../settings/LockScreen';

import {ModalBackdropGuard} from './ModalBackdropGuard';

function ApplicationShell(actions:ShellActions) {
    useSyncExternalStore(window.i18n.subscribe,window.i18n.snapshot);
    return <>
        <StartupPresentation app={actions.app}/>
        <ApplicationActivity app={actions.app}/>
        <RestoreNotice/>
        <ToastStack/>
        <RequestProgressBar/>
        <ModalBackdropGuard/>
        <OfflineDemoBanner server={actions.server}/>
        <NavigationProvider><ApplicationChrome {...actions}/></NavigationProvider>
        <div id="confirmMount"/>
        <div id="quickReviewMount"/>
        <div id="aiActionMount"/>
        <div id="promptMount"/>
        <PayDialogs {...actions}/>
        <OperationDialog form={operationForm}/>
        <OperationAutomationHost/>
        <BankDialogWorkspace bank={bankActions}/>
        <ImportExportDialogs {...actions}/>
        <CleanupWorkspace/>
        <LicenseDialogs {...actions}/>
        <ChangelogDialog/>
        <ProfileDialogs {...actions}/>
        <ServerDialog {...actions}/>
        <LockScreen {...actions}/>
    </>;
}

export function mountApplicationShell(element:HTMLElement,actions:ShellActions) {
    flushSync(()=>containerRoot(element).render(<ApplicationShell {...actions}/>));
}
