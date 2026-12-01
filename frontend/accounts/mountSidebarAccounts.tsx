import {SidebarAccounts, type SidebarAccountsProps} from './SidebarAccounts';
import {mountUpdatingScreen} from '../mountUpdatingScreen';

export function mountSidebarAccounts(container: HTMLElement, props: SidebarAccountsProps) {
    return mountUpdatingScreen(container, props, state => <SidebarAccounts {...state} />);
}
