import {createRef, useCallback, useEffect, useImperativeHandle, useRef, useState} from 'react';
import {PointSummary} from './PointSummary';
import {pointService, type PointData} from './pointService';

interface PointHandle {
    load(): Promise<void>;
    destroy(): void;
}
const activePanel = createRef<PointHandle>();

export const overviewPoint = {
    load: () => activePanel.current?.load(),
    destroy: () => activePanel.current?.destroy(),
};

export function OverviewPointPanel({service = pointService, pollInterval = 15000}: {
    service?: typeof pointService;
    pollInterval?: number;
}) {
    const [data, setData] = useState<PointData>();
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(() => service._open());
    const timer = useRef<number | undefined>(undefined);
    const revision = useRef(0);
    const stop = useCallback(() => {
        revision.current++;
        window.clearTimeout(timer.current);
    }, []);
    useEffect(() => stop, [stop]);
    useImperativeHandle(activePanel, () => ({
        destroy: stop,
        async load() {
            stop();
            const request = revision.current;
            setLoading(true);
            let polls = 0;
            async function refresh(initial: boolean) {
                try {
                    const result = await service.fetch();
                    if (request !== revision.current) return;
                    setData(result);
                    setLoading(false);
                    if (!result.ai?.writing) return;
                } catch (error) {
                    if (request !== revision.current) return;
                    if (initial) {
                        console.warn('[OverviewPoint] Point indisponible :', error);
                        setLoading(false);
                        setData(undefined);
                        return;
                    }
                }
                if (polls < 8) {
                    polls++;
                    timer.current = window.setTimeout(() => void refresh(false), pollInterval);
                }
            }
            await refresh(true);
        },
    }), [service, pollInterval, stop]);

    const t = service._t.bind(service);
    const org = window.app?.config?.enable_org_mode;
    const skeleton = loading && !data?.available && String(org) !== 'true';
    const period = data?.period;
    const details = data?.details ?? [];
    const title = t('point_title', 'Le point');
    const content = data?.available ? service._text(data) : undefined;
    return <section id="ovPoint" className={'ov-point' + (skeleton ? ' is-loading' : content ? ' is-' + (data?.health || 'ok') : '')}
        aria-live="polite" aria-busy={skeleton || undefined} hidden={!skeleton && !content}>
        {skeleton && <>
            <div className="ov-point-head"><h3 className="ov-point-title"><span className="ov-point-dot" aria-hidden="true"/>{title}</h3></div>
            <div className="ov-point-skeleton" aria-hidden="true"><span/><span/><span/><span className="is-meta"/></div>
            <div className="ov-point-actions"><span className="ov-point-skeleton-btn" aria-hidden="true"/></div>
        </>}
        {data && content && <PointSummary title={title}
            period={t('point_period', 'Du {start} au {end} · jour {day} sur {total}', {
                start:service._day(period?.start), end:service._day(period?.end), day:period?.days_elapsed, total:period?.days_total,
            })}
            text={content.text} meta={service._meta(data, content.byAi)} open={open} details={details}
            detailsLabel={open ? t('point_less', 'Masquer le détail') : t('point_more', 'Voir le détail ({n})', {n:details.length})}
            deepenLabel={data.ai?.enabled ? t('point_deepen', "Approfondir avec l'IA") : undefined}
            toggle={() => {
                setOpen(!open);
                try { window.ProfileStorage?.set('home_point_open', !open); } catch { /* Disponible en mémoire. */ }
            }}
            deepen={() => void service.deepen(data)} follow={link => service.follow(link)} />}
    </section>;
}
