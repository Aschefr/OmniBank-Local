export const notificationMenuEvent = 'omnibank:notification-menu';

export function requestNotificationMenu(open:boolean) {
    document.dispatchEvent(new CustomEvent(notificationMenuEvent, {detail:open}));
}
