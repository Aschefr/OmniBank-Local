import {OverviewScreen, type OverviewProps} from './OverviewScreen';
import {mountUpdatingScreen} from '../mountUpdatingScreen';

export function mountOverview(container: HTMLElement, props: OverviewProps) {
    const screen = mountUpdatingScreen<OverviewProps['tracking']>(container, undefined, tracking => <OverviewScreen {...props} tracking={tracking} />);
    return { updateTracking: screen.update, unmount: screen.unmount };
}
