import {LineIcon} from '../layout/LineIcon';
import {flushSync} from 'react-dom';
import {useImperativeHandle,useState,type RefObject} from 'react';
import {AccountBadges} from './AccountBadges';
import {formatCurrency} from '../common/format';
import {toggleAccountSelection} from './accountSelection';
import type {ReportAccount} from './report';

type Account = Pick<ReportAccount,'id' | 'name' | 'color' | 'balance'>;
type TypeOptions = {
    type:string; label:string; categories:string[]; selected:boolean; checkedCats:string[]; pageBreak:boolean;
};
interface FilterActions {
    save(selected:boolean,checkedCats:string[]):void; changeBreak(type:string, enabled:boolean):void; t(key:string):string;
}

export function TypeFilters({group,save,changeBreak,t,controlled=false}:FilterActions & {group:TypeOptions;controlled?:boolean}) {
    const [localSelected,setSelected] = useState(group.selected);
    const [localCats,setCategories] = useState(new Set(group.checkedCats));
    const [localBreak,setPageBreak] = useState(group.pageBreak);
    const selected = controlled ? group.selected : localSelected;
    const categories = controlled ? new Set(group.checkedCats) : localCats;
    const pageBreak = controlled ? group.pageBreak : localBreak;
    function setGroup(value:boolean) {
        const next = value ? group.categories : [];
        setSelected(value);
        setCategories(new Set(next));
        save(value,next);
    }
    function setCategory(name:string, enabled:boolean) {
        const next = new Set(categories);
        if (enabled) next.add(name); else next.delete(name);
        setCategories(next);
        save(selected,[...next]);
    }
    return <div style={{marginBottom:12,background:'rgba(0,0,0,0.02)',padding:'8px 12px',borderRadius:8}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:6}}>
            <label style={{display:'flex',alignItems:'center',gap:8,fontWeight:600,cursor:'pointer'}}>
                <input type="checkbox" className="export-type-cb" value={group.type} checked={selected}
                    onChange={event => setGroup(event.currentTarget.checked)}/> {group.label}
            </label>
            <label style={{fontSize:11,color:'var(--text-muted)',display:'flex',alignItems:'center',gap:4,cursor:'pointer',background:'rgba(0,0,0,0.04)',padding:'2px 8px',borderRadius:4}}
                title={t('export_type_pagebreak_tooltip') || 'Insérer un saut de page avant ce tableau'}>
                <input type="checkbox" className="export-type-pagebreak-cb" data-type={group.type} checked={pageBreak}
                    onChange={event => {setPageBreak(event.currentTarget.checked); changeBreak(group.type,event.currentTarget.checked);}}/>
                <span>️ {t('export_type_pagebreak') || 'Saut de page avant'}</span>
            </label>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill, minmax(180px, 1fr))',gap:6}}>
            {group.categories.map(name => <label key={name} style={{display:'flex',alignItems:'center',gap:8,marginLeft:20,cursor:'pointer',fontSize:12}}>
                <input type="checkbox" className="export-cat-cb" data-type={group.type} value={name} checked={categories.has(name)}
                    onChange={event => setCategory(name,event.currentTarget.checked)}/> {name}
            </label>)}
        </div>
    </div>;
}

function BalanceChoice({account,checked,update}: {account:Account;checked:boolean;update(value:boolean):void}) {
    const [edited,setEdited] = useState(false);
    const color = account.color || '#3366ff';
    return <label style={{display:'flex',alignItems:'center',gap:6,fontSize:12,background:'var(--bg-surface)',padding:'6px 8px',borderRadius:6,cursor:'pointer',
        border:'1px solid '+(edited && checked ? color : 'var(--border-color)'),transition:'all 0.2s'}}>
        <input type="checkbox" className="export-balance-cb" value={account.id} checked={checked} onChange={event => {
            setEdited(true); update(event.currentTarget.checked);
        }}/>
        <span style={{width:10,height:10,borderRadius:'50%',background:color,flexShrink:0}}/>
        <span style={{color,fontWeight:600,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}} title={account.name}>{account.name}</span>
        <span className="privacy-blur" style={{marginLeft:'auto',fontSize:11,color:edited ? (checked ? color : 'inherit') : 'var(--text-muted)',
            fontWeight:edited && checked ? 600 : 'normal',whiteSpace:'nowrap'}}>{formatCurrency(account.balance)}</span>
    </label>;
}

type FontField = 'title' | 'table';
export interface ReportPreferences {
    groups:TypeOptions[]; accounts:Account[]; selectedAccounts:number[] | null;
    changeAccounts(ids:number[] | null):void; saveSelection(types:string[],cats:string[]):void; changeBreak(type:string,value:boolean):void;
    years:string[];
    savedYears:string[];
    includeInactive:boolean;
    titleSize:string | null;
    tableSize:string;
    t(key:string):string;
    update():void;
    changeSize(field:FontField,value:string):void;
}

export function ReportFontSize({field,size,t,changeSize}:Pick<ReportPreferences,'t' | 'changeSize'> & {field:FontField;size:string}) {
    const title = field === 'title';
    return <label style={{fontSize:13,display:'flex',alignItems:'center',gap:8}}>
        <span>{t('export_'+field+'_font_size') || (title ? 'Titre :' : 'Tableaux :')}</span>
        <select id={title ? 'exportTitleFontSize' : 'exportTableFontSize'} className="inline-input"
            style={{width:140}} value={size} onChange={event => changeSize(field,event.currentTarget.value)}>
            <option value="small">{t('export_font_size_small') || 'Petit'}</option>
            <option value="medium">{t('export_font_size_medium') || 'Moyen (Défaut)'}</option>
            <option value="large">{t('export_font_size_large') || 'Grand'}</option>
        </select>
    </label>;
}

const optionLabel = {display:'flex',alignItems:'center',gap:8,cursor:'pointer',fontSize:12} as const;

export interface ReportChoiceHandle {
    replaceGroups(groups:TypeOptions[]):void;
    snapshot():{selectedTypes:string[]; selectedCats:string[]; typesWithExclusions:string[]; typePageBreaks:Record<string,boolean>;
        selectedYearsTotals:string[]; includeInactive:boolean; selectedBalanceIds:number[]; titleFontSize:string; tableFontSize:string};
}

export function useReportChoices(options:ReportPreferences | undefined, handle?:RefObject<ReportChoiceHandle | null>) {
    const [groups,setGroups] = useState(options?.groups ?? []);
    const [selectedYears,setYears] = useState((options?.years ?? []).filter(year => options?.savedYears.includes(year)));
    const [inactive,setInactive] = useState(options?.includeInactive ?? true);
    const [balances,setBalances] = useState(options?.accounts.map(account => account.id) ?? []);
    const [accountIds,setAccounts] = useState(options?.selectedAccounts ?? null);
    const [titleSize,setTitleSize] = useState(options?.titleSize ?? 'medium');
    const [tableSize,setTableSize] = useState(options?.tableSize ?? 'medium');
    const snapshot = () => ({
        selectedTypes:groups.filter(group => group.selected).map(group => group.type),
        selectedCats:groups.flatMap(group => group.checkedCats),
        typesWithExclusions:groups.filter(group => group.categories.length !== group.checkedCats.length).map(group => group.type),
        typePageBreaks:Object.fromEntries(groups.map(group => [group.type,group.pageBreak])),
        selectedYearsTotals:selectedYears, includeInactive:inactive, selectedBalanceIds:balances,
        titleFontSize:titleSize, tableFontSize:tableSize,
    });
    useImperativeHandle(handle,() => ({
        snapshot,
        replaceGroups(incoming) {
            flushSync(() => setGroups(previous => incoming.map(group => {
                const old = previous.find(entry => entry.type === group.type);
                if (!old) return group;
                return {...group,selected:old.selected,pageBreak:old.pageBreak,
                    checkedCats:group.categories.filter(name => !old.categories.includes(name) || old.checkedCats.includes(name))};
            })));
        },
    }));
    if (!options) return {};
    const {t,update} = options;
    const fonts = (['title','table'] as const).filter(field => field === 'table' || options.titleSize !== null)
        .map(field => <ReportFontSize key={field} field={field} size={field === 'title' ? titleSize : tableSize} t={t}
            changeSize={(_,value) => {(field === 'title' ? setTitleSize : setTableSize)(value);options.changeSize(field,value);}}/>);
    const annual = <>
        <div style={{marginBottom:12}}><h5 style={{marginBottom:6,color:'var(--text-muted)',fontSize:11}}>{t('export_annual_totals_section')}</h5>
            <div style={{display:'flex',gap:16,flexWrap:'wrap'}}>{options.years.map(year => <label key={year} style={{...optionLabel,gap:6}}>
                <input type="checkbox" className="export-year-total-cb" value={year} checked={selectedYears.includes(year)} onChange={e => {
                    setYears(e.currentTarget.checked ? [...selectedYears,year] : selectedYears.filter(item => item !== year));update();
                }}/> {year}</label>)}</div>
        </div>
        <div style={{marginBottom:12}}><label style={optionLabel}><input type="checkbox" id="exportIncludeInactive" checked={inactive}
            onChange={e => {setInactive(e.currentTarget.checked);update();}}/><span><LineIcon name="eye"/> {t('export_include_inactive_cats')}</span></label></div>
    </>;
    const types = groups.map(group => <TypeFilters key={group.type} controlled group={group} t={t}
        save={(selected,checkedCats) => {
            const next = groups.map(item => item.type === group.type ? {...group,selected,checkedCats} : item);
            setGroups(next);
            options.saveSelection(next.filter(item => item.selected).map(item => item.type), next.flatMap(item => item.checkedCats));
            update();
        }} changeBreak={(type,pageBreak) => {
            setGroups(groups.map(item => item.type === type ? {...item,pageBreak} : item));
            options.changeBreak(type,pageBreak);update();
        }}/>);
    const balanceChoices = options.accounts.map(account => <BalanceChoice key={account.id} account={account} checked={balances.includes(account.id)}
        update={value => {setBalances(value ? [...balances,account.id] : balances.filter(id => id !== account.id));update();}}/>);
    const accounts = <AccountBadges accounts={options.accounts} selectedAccounts={accountIds} allLabel={t('analytics_all_accounts')}
        toggle={id => {const next=toggleAccountSelection(accountIds,id,options.accounts.length);setAccounts(next);options.changeAccounts(next);}}/>;
    return {fonts,annual,types,balances:balanceChoices,accounts};
}
