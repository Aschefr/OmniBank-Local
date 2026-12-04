import { OverviewScreen, type OverviewProps } from './OverviewScreen';
import { mountUpdatingScreen } from '../mountUpdatingScreen';

export function mountOverview(container: HTMLElement, props: OverviewProps) {
    let model: Pick<OverviewProps, 'tracking' | 'accounts' | 'health'> = { tracking: props.tracking, accounts: props.accounts };
    const screen = mountUpdatingScreen(container, model, next => <OverviewScreen {...props} {...next} />);
    function update(next: typeof model) {
        model = { ...model, ...next };
        screen.update(model);
    }
    return {
        updateHealth: (health:OverviewProps['health']) => update({health}),
        updateTracking: (tracking: OverviewProps['tracking']) => update({ tracking }),
        updateOverviewAccounts: (accounts: OverviewProps['accounts']) => update({ accounts }), unmount: screen.unmount
    };
}
