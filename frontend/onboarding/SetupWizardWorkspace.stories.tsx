import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,spyOn} from 'storybook/test';
import {SetupWizardWorkspace} from './SetupWizardWorkspace';
import {setupWizard} from './setupWizard';

export default {title:'Setup/Workspace',component:SetupWizardWorkspace} satisfies Meta<typeof SetupWizardWorkspace>;
export const RemoveBrowserListeners:StoryObj<typeof SetupWizardWorkspace> = {
    render:function Workspace() {
        const [mounted,setMounted] = useState(true);
        return <><button onClick={() => setMounted(false)}>Unmount</button>{mounted && <SetupWizardWorkspace/>}</>;
    },
    play:async ({canvas,userEvent}) => {
        const fetchStatus = spyOn(setupWizard,'demoActive').mockResolvedValue(false);
        const detachVisibility = spyOn(document,'removeEventListener');
        const detachMutation = spyOn(window,'removeEventListener');
        try {
            window.dispatchEvent(new Event('omnibank:data:mutated'));
            await expect(fetchStatus).toHaveBeenCalled();
            await userEvent.click(canvas.getByRole('button',{name:'Unmount'}));
            await expect(detachVisibility).toHaveBeenCalledWith('visibilitychange',expect.any(Function));
            await expect(detachMutation).toHaveBeenCalledWith('omnibank:data:mutated',expect.any(Function));
            fetchStatus.mockClear();
            window.dispatchEvent(new Event('omnibank:data:mutated'));
            await expect(fetchStatus).not.toHaveBeenCalled();
        } finally {fetchStatus.mockRestore();detachVisibility.mockRestore();detachMutation.mockRestore();}
    },
};
