import {useState} from 'react';
import {flushSync} from 'react-dom';
import {renderContainer} from '../containerRoot';
import {AccountBadges} from './AccountBadges';
import type {ReportAccount, TypeData} from './report';

type Account = Pick<ReportAccount,'id' | 'name' | 'color' | 'balance'>;
type TypeOptions = {
    type:string; label:string; categories:string[]; selected:boolean; checkedCats:string[]; pageBreak:boolean;
};
interface FilterActions {
    save():void; changeBreak(type:string, enabled:boolean):void; t(key:string):string;
}

export function TypeFilters({group,save,changeBreak,t}:FilterActions & {group:TypeOptions}) {
    const [selected,setSelected] = useState(group.selected);
    const [categories,setCategories] = useState(new Set(group.checkedCats));
    const [pageBreak,setPageBreak] = useState(group.pageBreak);
    function setGroup(value:boolean) {
        flushSync(() => {
            setSelected(value);
            setCategories(new Set(value ? group.categories : []));
        });
        save();
    }
    function setCategory(name:string, enabled:boolean) {
        const next = new Set(categories);
        if (enabled) next.add(name); else next.delete(name);
        flushSync(() => setCategories(next));
        save();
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
                <span>✂️ {t('export_type_pagebreak') || 'Saut de page avant'}</span>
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

function BalanceChoice({account,update}: {account:Account; update():void}) {
    const [checked,setChecked] = useState(true);
    const [edited,setEdited] = useState(false);
    const color = account.color || '#3366ff';
    return <label style={{display:'flex',alignItems:'center',gap:6,fontSize:12,background:'var(--bg-surface)',padding:'6px 8px',borderRadius:6,cursor:'pointer',
        border:'1px solid '+(edited && checked ? color : 'var(--border-color)'),transition:'all 0.2s'}}>
        <input type="checkbox" className="export-balance-cb" value={account.id} checked={checked} onChange={event => {
            setEdited(true); setChecked(event.currentTarget.checked); update();
        }}/>
        <span style={{width:10,height:10,borderRadius:'50%',background:color,flexShrink:0}}/>
        <span style={{color,fontWeight:600,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}} title={account.name}>{account.name}</span>
        <span className="privacy-blur" style={{marginLeft:'auto',fontSize:11,color:edited ? (checked ? color : 'inherit') : 'var(--text-muted)',
            fontWeight:edited && checked ? 600 : 'normal',whiteSpace:'nowrap'}}>{formatCurrency(account.balance)}</span>
    </label>;
}

export const exportControls = {
    renderExportTypes(host:HTMLElement, byType:Record<string,TypeData>, typeChecked:(type:string)=>boolean,
        catChecked:(name:string,type:string)=>boolean, actions:FilterActions) {
        renderContainer(host,Object.entries(byType).map(([type,data]) => {
            const categories = Object.keys(data.categories || {}).sort();
            const group = {type,label:window.app.getTypeLabel(type),categories,selected:typeChecked(type),
                checkedCats:categories.filter(cat => catChecked(cat,type)),pageBreak:ProfileStorage.get('print_type_pagebreak_'+type) === 'true'};
            return <TypeFilters key={JSON.stringify(group)} group={group} {...actions}/>;
        }));
    },
    renderExportBalances(host:HTMLElement,accounts:Account[],update:()=>void) {
        renderContainer(host,accounts.map(account => <BalanceChoice key={account.id} account={account} update={update}/>));
    },
    renderExportAccounts(host:HTMLElement,accounts:Account[],selected:number[] | null,toggle:(id:number | null)=>void) {
        renderContainer(host,<AccountBadges accounts={accounts} selectedAccounts={selected} toggle={toggle} allLabel={window.i18n.t('analytics_all_accounts')}/>);
    },
};
