import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';
import { cockpitAutopilot } from './cockpitAutopilot';
import fr from '../../static/i18n/fr.json';
import { OverviewScreen } from './OverviewScreen';

export default { title: 'Écrans/Cockpit', component: OverviewScreen, args: {
    t: key => (fr as Record<string,string>)[key] ?? key, sync: fn(), money:n=>n.toFixed(2)+' €',
    actions: { selectAccount: fn(), showAddModal: fn(), toggleAutopilotState:fn(async()=>{}), _renderAutopilotWidget:fn(async()=>{}),
        toggleForecastTrackingHint: fn(), toggleForecastTracking: fn() },
    tracking: { title: 'Suivi des prévisions', hint: 'Détails du calcul', status: 'below', statusText: '300 €', open: true,
        hintOpen: true, exercise: false, note: '1er novembre', pace: { level: 'warning', text: 'Rythme élevé' } },
} } satisfies Meta<typeof OverviewScreen>;
export const Forecast: StoryObj<typeof OverviewScreen> = {
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByText('300 €')).toHaveClass('is-below');
        await userEvent.click(canvas.getByRole('button', { name: fr.cockpit_track_hide }));
        await expect(args.actions.toggleForecastTracking).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button', { name: 'Détails du calcul' }));
        await expect(args.actions.toggleForecastTrackingHint).toHaveBeenCalledOnce();
    },
};

export const AutopilotPopover: StoryObj<typeof OverviewScreen> = {
    decorators:[Story=><><style>{'#overviewRoot, #overviewRoot * { animation: none !important; transition: none !important; }'}</style><Story/></>],
    play: async ({ canvas }) => {
        const button = canvas.getByRole('button', { name: /Auto-Pilote/i });
        try {
            cockpitAutopilot.showAutopilotPopover();
            await waitFor(() => expect(button).toHaveAttribute('aria-expanded','true'));
            const dialog=await canvas.findByRole('dialog');
            await expect(dialog).toBeVisible();
        } finally {
            cockpitAutopilot.closeAutopilotPopover();
        }
        await waitFor(() => expect(button).toHaveAttribute('aria-expanded','false'));
    },
};

export const CollapsedExerciseTracking: StoryObj<typeof OverviewScreen> = {
    args: {tracking:{title:'Suivi de l’exercice', hint:'Détail', status:'first-day',
        statusText:'Premier jour', open:false, hintOpen:false, exercise:true, note:''}},
    play: async ({canvas, args, userEvent}) => {
        await expect(canvas.queryByRole('img', {name:/Suivi de l’exercice/})).toBeNull();
        const button = canvas.getByRole('button', {name:fr.cockpit_track_show});
        await waitFor(() => expect(button).toHaveAttribute('aria-expanded','false'));
        await userEvent.click(button);
        await expect(args.actions.toggleForecastTracking).toHaveBeenCalledOnce();
    },
};

export const AccountSelection:StoryObj<typeof OverviewScreen>={
    args:{accounts:{selected:'',accounts:[
        {id:11,name:'Club <local>',type:'checking',balance:-12.45},
        {id:12,name:'Livret',type:'Livret',balance:0.01},
        {id:13,name:'Closed',type:'loan',is_closed:true,balance:7},
    ]}},
    play:async({canvas,userEvent,args})=>{
        const trigger=canvas.getByRole('button',{name:/Tous les comptes/});
        await userEvent.click(trigger);
        await expect(canvas.queryByText('Closed')).toBeNull();
        const item=canvas.getByRole('option',{name:/Club <local>/});
        item.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.actions.selectAccount).toHaveBeenCalledWith('11');
        await expect(trigger).toHaveFocus();
        await expect(trigger).toHaveAttribute('aria-expanded','false');
    },
};
