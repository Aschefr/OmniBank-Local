import {useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {offsetDate} from './offsetDate';

function DateControl() {
    const [value,setValue] = useState('2028-03-01');
    return <><output>{value}</output><button onClick={() => setValue(offsetDate(value,-1) ?? value)}>Jour précédent</button></>;
}

export default {title:'Opérations/Décalage de date', component:DateControl} satisfies Meta<typeof DateControl>;
export const LeapDay:StoryObj<typeof DateControl> = {
    play:async ({canvas,userEvent}) => {
        await userEvent.click(canvas.getByRole('button'));
        await expect(canvas.getByRole('status')).toHaveTextContent('2028-02-29');
    },
};
