export interface AnalyticsFilters {
    mode:string; period:string; reconciled:string; selectedYears:string[] | null; selectedAccounts:number[] | null;
    custom:{enabled:boolean;start:string | null;end:string | null};
}

export function storedAnalyticsFilters():AnalyticsFilters {
    const read=(key:string) => window.ProfileStorage?.get('analytics_'+key);
    let years:unknown;
    try {years=JSON.parse(read('years_totals') || 'null');} catch { /* Ancienne préférence. */ }
    return {mode:read('display_mode') === 'charts' ? 'charts' : 'tables',
        period:read('period') || 'y'+new Date().getFullYear(),reconciled:read('reconciled') || 'all',
        selectedYears:Array.isArray(years) ? years.map(String) : null,selectedAccounts:null,
        custom:{enabled:read('custom_range_enabled') === 'true',start:read('custom_range_start') || null,end:read('custom_range_end') || null}};
}

export function persistAnalyticsFilters(previous:AnalyticsFilters,next:AnalyticsFilters) {
    const write=(key:string,value:string | boolean | null) => {
        if (value === null) ProfileStorage.remove('analytics_'+key);
        else ProfileStorage.set('analytics_'+key,value);
    };
    if (next.mode !== previous.mode) write('display_mode',next.mode);
    if (next.period !== previous.period) write('period',next.period);
    if (next.reconciled !== previous.reconciled) write('reconciled',next.reconciled);
    if (next.selectedYears !== previous.selectedYears) write('years_totals',JSON.stringify(next.selectedYears));
    if (next.custom.enabled !== previous.custom.enabled) write('custom_range_enabled',next.custom.enabled);
    if (next.custom.start !== previous.custom.start) write('custom_range_start',next.custom.start);
    if (next.custom.end !== previous.custom.end) write('custom_range_end',next.custom.end);
}

export const activeAnalyticsFilters: {current:{read():AnalyticsFilters;setDisplayMode(mode:string):void} | null} = {current:null};
const read = () => activeAnalyticsFilters.current?.read() ?? storedAnalyticsFilters();

// Le moteur de rapport et les graphiques lisent la sélection courante sans dépendre du DOM.
export const analyticsQuery = {
    get selectedYears() {return read().selectedYears;},
    get selectedAccountIds() {return read().selectedAccounts;},
    get displayMode() {return read().mode;},
    get reconciled() {return read().reconciled;},
    get customRange() {return read().custom;},
    get selectedYear() {const period=read().period;return period.startsWith('y') ? Number(period.slice(1)) : null;},
    get months() {const period=read().period;return period.startsWith('m') ? Number(period.slice(1)) : null;},
    setDisplayMode(mode:string) {activeAnalyticsFilters.current?.setDisplayMode(mode);},
};
