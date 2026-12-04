import {useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';
import {GlobalProgress, type RequestProgress} from './progress';

export function RequestProgressBar({progress = GlobalProgress}: {progress?: RequestProgress}) {
    const {phase, width} = useSyncExternalStore(progress.subscribe, progress.snapshot);
    if (phase === 'unseen') return null;

    const stateClass = phase === 'active' || phase === 'done' ? ' is-' + phase : '';
    return createPortal(
        <div id="globalProgressBar" className={'global-progress-bar' + stateClass} style={{width: width + '%'}} aria-hidden="true"/>,
        document.body
    );
}
