import {createRef,useImperativeHandle,useRef,useState} from 'react';
import {toggleAccountSelection} from './accountSelection';
import {storedAnalyticsFilters,type AnalyticsFilters} from './filterPreferences';
import type {AnalyticsProps} from './AnalyticsScreen';

const mounted = createRef<{read():AnalyticsFilters;setDisplayMode(mode:string):void}>();
const read = () => mounted.current?.read() ?? storedAnalyticsFilters();

// Le moteur de rapport et les graphiques lisent la sélection courante sans dépendre du DOM.
export const analyticsQuery = {
    get selectedYears() {return read().selectedYears;},
    get selectedAccountIds() {return read().selectedAccounts;},
    get displayMode() {return read().mode;},
    get reconciled() {return read().reconciled;},
    get customRange() {return read().custom;},
    get selectedYear() {const period=read().period;return period.startsWith('y') ? Number(period.slice(1)) : null;},
    get months() {const period=read().period;return period.startsWith('m') ? Number(period.slice(1)) : null;},
    setDisplayMode(mode:string) {mounted.current?.setDisplayMode(mode);},
};

export function useAnalyticsFilters(props:AnalyticsProps) {
    const [filters,setFilters] = useState<AnalyticsFilters>(() => ({
        mode:props.mode,period:props.period,reconciled:props.reconciled,selectedYears:props.selectedYears,
        selectedAccounts:props.selectedAccounts,custom:props.custom,
    }));
    const latest = useRef(filters);
    function change(patch:Partial<AnalyticsFilters>) {
        const previous=latest.current, next={...previous,...patch};
        latest.current=next;
        setFilters(next);
        props.actions.applyFilters(previous,next);
    }
    function setDisplayMode(mode:string) {change({mode:mode === 'charts' ? 'charts' : 'tables'});}
    useImperativeHandle(mounted,() => ({read:() => latest.current,setDisplayMode}));
    const actions = {
        showExportModal:() => props.actions.showExportModal(),
        setDisplayMode,
        changeFilter(key:'period'|'reconciled',value:string) {change({[key]:value});},
        toggleAccount(id:number) {change({selectedAccounts:toggleAccountSelection(latest.current.selectedAccounts,id,props.accounts.length)});},
        toggleAllAccounts() {change({selectedAccounts:null});},
        onYearToggle(year:string,checked:boolean) {
            const years=latest.current.selectedYears ?? props.years;
            change({selectedYears:checked ? [...new Set([...years,year])] : years.filter(item => item!==year)});
        },
        onCustomRangeToggle(enabled:boolean) {
            let {start,end}=latest.current.custom;
            if (enabled && !start) {
                const now=new Date();start=now.getFullYear()+'-01-01';end=now.toISOString().slice(0,10);
            }
            change({custom:{enabled,start,end}});
        },
        onCustomRangeChange(start:string|null,end:string|null) {
            if (start && end && start>end) {props.actions.invalidRange();return;}
            change({custom:{...latest.current.custom,start,end}});
        },
    };
    return {...props,...filters,actions};
}
