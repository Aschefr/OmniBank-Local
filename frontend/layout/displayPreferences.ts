import {ProfileStorage} from '../common/browserState';

type Preference = 'privacy' | 'compact';

export class DisplayPreferences extends EventTarget {
    private ready = false;
    private values = {privacy: false, compact: false};
    constructor(private refreshLedgers: () => void) { super(); }

    snapshot = () => this.values;
    subscribe = (listener: () => void) => {
        this.addEventListener('preferences-updated', listener);
        return () => this.removeEventListener('preferences-updated', listener);
    };

    load() {
        this.ready = true;
        this.values = {
            privacy: ProfileStorage.get('omni_privacy') === 'true',
            compact: ProfileStorage.get('omni_compact') === 'true',
        };
        this.apply();
    }

    toggle(key: Preference) {
        if (!this.ready) return;
        const enabled = !this.values[key];
        this.values = {...this.values, [key]: enabled};
        ProfileStorage.set('omni_' + key, enabled);
        this.apply();
        if (key === 'compact') {
            localStorage.setItem('omni_compact', String(enabled));
            this.refreshLedgers();
        }
    }

    private apply() {
        document.body.classList.toggle('privacy-mode', this.values.privacy);
        document.body.classList.toggle('compact-mode', this.values.compact);
        this.dispatchEvent(new Event('preferences-updated'));
    }
}
