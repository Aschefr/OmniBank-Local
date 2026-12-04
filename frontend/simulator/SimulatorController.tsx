import {mountUpdatingScreen} from '../mountUpdatingScreen';
import {ConnectedSimulatorScreen} from './SimulatorScreen';
import {SimulatorModel} from './simulatorModel';

// The route adapter preserves the desktop shell's simulator entry points.
export class SimulatorController extends SimulatorModel {
    private screen: {unmount(): void} | null = null;
    openAddEventModal() { this.requestEventDialog?.(); }
    requestEventDialog?: () => void;

    render() {
        const root = document.getElementById('mainContent');
        if (!root || this.host.app.currentView !== 'simulator') return;
        this.destroy();
        this.screen = mountUpdatingScreen(root, this, store => <ConnectedSimulatorScreen store={store} />);
    }

    destroy() {
        this.screen?.unmount();
        this.screen = null;
    }
}
