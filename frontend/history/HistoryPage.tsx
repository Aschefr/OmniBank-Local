import { SheetIcon, usePhoneSheet } from '../PhoneSheet';
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { HistoryDetail, type References } from './HistoryDetail';
import { HistoryScreen } from './HistoryScreen';
import { historyRow, type HistoryAction } from './model';

export interface HistoryServices {
    list: (offset: number, limit: number) => Promise<HistoryAction[]>;
    references: () => Promise<References>;
    t: (key: string) => string;
    lang: string;
    undo: (id: number) => Promise<void>;
    purge: () => Promise<void>;
    report: () => void;
}
export function HistoryPage({ services, ref }: { services: HistoryServices; ref?: Ref<{ refresh: () => Promise<void> }> }) {
    const sheet = usePhoneSheet();
    const {t} = services;
    const limit = 50;
    const [offset, setOffset] = useState(0);
    const [actions, setActions] = useState<HistoryAction[] | null>(null);
    const [selected, setSelected] = useState<HistoryAction | null>(null);
    const generation = useRef(0);
    const refresh = useCallback(async () => {
        const version = ++generation.current;
        try {
            const result = await services.list(offset, limit);
            if (version === generation.current) setActions(result);
        } catch {
            if (version === generation.current) services.report();
        }
    }, [services, offset]);
    useImperativeHandle(ref, () => ({ refresh }), [refresh]);
    useEffect(() => { void refresh(); return () => { generation.current++; }; }, [refresh]);
    const find = (id: number) => actions?.find(a => a.id === id) || null;
    return <>
        <HistoryScreen actions={actions} offset={offset} limit={limit} lang={services.lang} t={services.t}
            details={id => setSelected(find(id))} undo={id => void services.undo(id)}
            menu={(id, trigger) => {
                const action = find(id);
                if (!action) return;
                const row = historyRow(action,t);
                sheet.open({trigger, header:<>
                    <div className="plist-sheet-top"><div className="plist-sheet-title">{row.label}</div>
                        {row.amount && <div className="plist-sheet-amt privacy-blur">{row.amount}</div>}</div>
                    <div className="plist-sheet-line"><span className={'plist-status ' + (action.is_undone ? 'is-muted' : row.tone)}>
                        {action.is_undone ? t('history_undone') : row.type}</span> · {row.entity}</div>
                    <div className="plist-sheet-sub">{row.date?.toLocaleString()}{row.user !== '-' && ' · ' + row.user}</div></>,
                    actions:[
                        {icon:<SheetIcon name="search"/>, label:t('history_sheet_details'), run:() => setSelected(action)},
                        ...action.is_undone ? [] : [{icon:<SheetIcon name="undo"/>, label:t('history_sheet_undo'), run:() => void services.undo(id)}],
                    ],
                });
            }}
            page={next => { setActions(null); setOffset(next); }} purge={() => void services.purge()} />
        {sheet.element}
        {selected && <HistoryDetail key={selected.id} action={selected} t={services.t} references={services.references} close={() => setSelected(null)} />}
    </>;
}
