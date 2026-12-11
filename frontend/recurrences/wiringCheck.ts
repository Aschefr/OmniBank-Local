// Vérification à la compilation : chaque action que le volet d'une récurrence appelle sur window.RecurrenceView
// doit être fournie par l'un des modules assemblés dans main.tsx. Sans elle, « Supprimer » appelait
// deleteTemplate, disparue depuis la v1.0.83, sans erreur de compilation.
import type {DetailsHost} from './details';
import type {timelineActions} from './timelineActions';
import type {recurrenceController} from './controller';
import type {seriesDetails} from './details';
import type {annualWizard} from './annualWizard';
import type {seriesDialogs} from './seriesDialogs';

type Assembled = typeof timelineActions & typeof recurrenceController & typeof seriesDetails & typeof annualWizard & typeof seriesDialogs;
type Actions<T> = {[K in keyof T]-?: NonNullable<T[K]> extends (...args: never[]) => unknown ? K : never}[keyof T];
type Missing = Exclude<Actions<DetailsHost>, keyof Assembled>;
export const detailsActionsWired: [Missing] extends [never] ? true : {missing: Missing} = true;
