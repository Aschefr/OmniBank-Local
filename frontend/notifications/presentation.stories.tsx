import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {noticePresentation, type Notice} from './presentation';

function GroupedNotices() {
    const notices:Notice[] = ['bank_sync','ai_report','system'].map((type,id) => ({
        type,id,is_read:false,title:['Relevé','Bilan','Profil'][id],content:'',created_at:'2026-01-01',
    }));
    const groups = noticePresentation._groupNotifications(notices,'type');
    return <>{groups.map(group => <section key={group.key}>
        <h3>{group.icon} {group.title}</h3>
        <ul>{group.items.map(item => <li key={item.id}>{item.title}</li>)}</ul>
    </section>)}</>;
}

export default {title:'Notifications/Groupes',component:GroupedNotices} satisfies Meta<typeof GroupedNotices>;
export const ByType: StoryObj<typeof GroupedNotices> = {
    play:async ({canvas}) => {
        await expect(canvas.getAllByRole('heading')).toHaveLength(3);
        await expect(canvas.getAllByRole('listitem').map(el => el.textContent)).toEqual(['Relevé','Bilan','Profil']);
    },
};
