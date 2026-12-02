import {renderContainer} from '../containerRoot';

interface Account {id:number;name:string;color?:string|null;is_closed?:boolean}
interface AccountProps {accounts:Account[];selected:number[];change(ids:number[]):void}
export function AccountChoices({accounts,selected,change}:AccountProps) {
    return accounts.filter(a=>!a.is_closed).map(a=>{
        const on=selected.includes(a.id),color=a.color || 'var(--accent)';
        return <label key={a.id} style={{display:'flex',alignItems:'center',gap:6,fontSize:12,background:'var(--bg-surface)',padding:'6px 8px',borderRadius:6,cursor:'pointer',border:'1px solid '+(on ? color : 'var(--border-color)'),transition:'all 0.2s'}}>
            <input type="checkbox" name="budgetAccount" value={a.id} data-color={color} checked={on}
                onChange={e=>change(e.currentTarget.checked ? [...selected,a.id] : selected.filter(id=>id!==a.id))}/>
            <span style={{width:10,height:10,borderRadius:'50%',background:color,flexShrink:0}}/>
            <div style={{display:'flex',flexDirection:'column',flex:1,overflow:'hidden'}}><span style={{fontWeight:on ? 600 : 'normal',color:on ? color : 'inherit',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}} title={a.name}>{a.name}</span></div>
        </label>;
    });
}
export function renderAccountChoices(host:HTMLElement,props:AccountProps) {renderContainer(host,<AccountChoices {...props}/>);}

interface Option {name:string;checked:boolean;owners?:string;average?:string}
export interface OptionGroup {title:string;options:Option[];taken?:boolean}
interface CategoryProps {groups:OptionGroup[];more:string;empty:string;takenHint:string;showMore():void;change(name:string,on:boolean):void}
export function CategoryChoices({groups,more,empty,takenHint,showMore,change}:CategoryProps) {
    const group=(g:OptionGroup)=><div key={g.title} className={'bv-cat-group'+(g.taken ? ' bv-cat-group--taken' : '')}>
        <div className="bv-cat-group-title">{g.title}{g.taken && <> <span className="bv-fold-count">{g.options.length}</span></>}</div>
        <div className="bv-cat-grid">{g.options.map(c=><label key={c.name} className={'bv-cat-opt'+(c.checked ? ' is-checked' : '')+(c.owners ? ' is-taken' : '')}
            title={c.owners ? takenHint : undefined}>
            <input type="checkbox" name="budgetCat" value={c.name} checked={c.checked} disabled={!!c.owners && !c.checked} onChange={e=>change(c.name,e.currentTarget.checked)}/>
            <span className="bv-cat-text"><span className="bv-cat-name">{c.name}</span>{c.owners && <span className="bv-cat-elsewhere">{c.owners}</span>}</span>
            {c.average && <span className="bv-cat-avg privacy-blur">~{c.average}</span>}</label>)}</div>
    </div>;
    if(!groups.length && !more) return <p className="bv-field-hint">{empty}</p>;
    return <>{groups.filter(g=>!g.taken).map(group)}{more && <button type="button" className="bv-link-btn" onClick={showMore}>{more}</button>}{groups.filter(g=>g.taken).map(group)}</>;
}
export function renderCategoryChoices(host:HTMLElement,props:CategoryProps) {renderContainer(host,<CategoryChoices {...props}/>);}

interface SelectedProps {chips:{name:string;owners?:string;removeLabel:string}[];hint:string;average:string;averageHint:string;useLabel:string;useAverage?:()=>void;remove(name:string):void}
export function SelectedCategories({chips,hint,average,averageHint,useLabel,useAverage,remove}:SelectedProps) {
    if(!chips.length) return <p className="bv-field-hint">{hint}</p>;
    return <><div className="bv-cat-chips">{chips.map(c=><button type="button" key={c.name} className={'bv-cat-chip'+(c.owners ? ' is-taken' : '')} data-cat={c.name}
        onClick={()=>remove(c.name)} title={c.owners || ''} aria-label={c.removeLabel}>{c.name}<svg className="bv-ico" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><use href="/static/img/budget-icons.svg#close"/></svg></button>)}</div>
        {average && <p className="bv-cat-sum"><span className="privacy-blur" title={averageHint}>{average}</span>{useAverage && <button type="button" className="bv-link-btn" onClick={useAverage}>{useLabel}</button>}</p>}</>;
}
export function renderSelectedCategories(host:HTMLElement,props:SelectedProps) {renderContainer(host,<SelectedCategories {...props}/>);}
