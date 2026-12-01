import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {WizardProgress} from './WizardProgress';

export default {title:'Assistant de démarrage/Progression',component:WizardProgress,
    args:{step:3,organisation:false}} satisfies Meta<typeof WizardProgress>;

export const Salary: StoryObj<typeof WizardProgress> = {
    play:async ({canvasElement}) => {
        await expect(canvasElement.querySelectorAll('.done')).toHaveLength(3);
        await expect(canvasElement.querySelector('[aria-current="step"] use')).toHaveAttribute('href','#ni-coins');
    },
};
export const Members: StoryObj<typeof WizardProgress> = {
    args:{organisation:true},
    play:async ({canvasElement}) => {
        await expect(canvasElement.querySelectorAll('.wizard-step-dot')).toHaveLength(8);
        await expect(canvasElement.querySelector('[aria-current="step"] use')).toHaveAttribute('href','#ni-users');
    },
};
