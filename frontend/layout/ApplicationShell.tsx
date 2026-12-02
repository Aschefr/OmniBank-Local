import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import type {ShellActions} from './shellActions';
import {OperationDialog} from '../transactions/OperationDialog';
import {operationForm} from '../transactions/formController';
import {mobileOpForm} from './mobileHeader';
import {ApplicationChrome} from '../layout/ApplicationChrome';
import {PayDialogs} from '../accounts/PayDialogs';
import {ImportExportDialogs} from '../import/ImportExportDialogs';
import {LicenseDialogs} from '../settings/LicenseDialogs';
import {ChangelogDialog} from '../layout/ChangelogDialog';
import {ProfileDialogs} from '../settings/ProfileDialogs';
import {ServerDialog} from '../settings/ServerDialog';
import {LockScreen} from '../settings/LockScreen';
import {ActionDialog} from '../chat/ActionDialog';

export function mountApplicationShell(element: HTMLElement, actions: ShellActions) {
    flushSync(() => containerRoot(element).render(<>
        <ApplicationChrome {...actions}/>
        <div id="confirmMount"/>
        <div id="quickReviewMount"/>
        <ActionDialog {...actions}/>
        <div id="promptMount"/>
        <PayDialogs {...actions}/>
        <OperationDialog form={operationForm} mobile={mobileOpForm}/>
        <div id="opPropagationMount"/>
        <ImportExportDialogs {...actions}/>
        <LicenseDialogs {...actions}/>
        <ChangelogDialog {...actions}/>
        <ProfileDialogs {...actions}/>
        <ServerDialog {...actions}/>
        <div id="pendingCrossMount"/>
        <LockScreen {...actions}/>
    </>));
}
