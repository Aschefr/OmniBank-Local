import {presentDialog} from '../common/InlineDialog';
import {mountUpdatingScreen} from '../mountUpdatingScreen';
import {createRef, useEffect, useImperativeHandle, useRef, useState} from 'react';

export interface RestorePoint {
    id: string;
    source: string;
    created_at?: string;
    batch_id?: string;
    line_count?: number;
}
export interface RestoreChoice {
    pointId: string;
    replay: boolean;
}
export interface RestoreOptionsProps {
    points: RestorePoint[];
    selected: RestoreChoice;
    t(key: string): string;
    tp(key: string, params: Record<string, string | number>): string;
    change(choice: RestoreChoice): void;
}

export function RestoreOptions({ points, selected, t, tp, change }: RestoreOptionsProps) {
    const [choice, setChoice] = useState(selected);
    function update(patch: Partial<RestoreChoice>) {
        const next = { ...choice, ...patch };
        setChoice(next);
        change(next);
    }

    return (
        <>
            <p style={{ margin: '0 0 10px', fontSize: 12.5, lineHeight: 1.5 }}>{t('autopilot_restore_explain')}</p>
            <div
                style={{
                    maxHeight: 220,
                    overflowY: 'auto',
                    border: '1px solid var(--border-color)',
                    borderRadius: 6,
                    padding: '4px 8px',
                    marginBottom: 10,
                }}
            >
                {points.map((point) => {
                    const date = point.created_at ? new Date(point.created_at).toLocaleString() : '';
                    const label =
                        point.source === 'before_restore'
                            ? tp('autopilot_restore_point_before', { date })
                            : tp('autopilot_restore_point_batch', {
                                  date,
                                  batch: (point.batch_id ?? '').slice(0, 8),
                                  count: point.line_count ?? 0,
                              });
                    return (
                        <label
                            key={point.id}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '6px 4px',
                                fontSize: 12.5,
                                cursor: 'pointer',
                            }}
                        >
                            <input
                                type="radio"
                                name="apRestorePoint"
                                value={point.id}
                                checked={choice.pointId === point.id}
                                onChange={() => update({ pointId: point.id })}
                            />
                            <span>{label}</span>
                        </label>
                    );
                })}
            </div>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                    type="checkbox"
                    id="apRestoreReplay"
                    style={{ marginTop: 2 }}
                    checked={choice.replay}
                    onChange={(event) => update({ replay: event.target.checked })}
                />
                <span>{t('autopilot_restore_replay')}</span>
            </label>
        </>
    );
}

export function mountRestoreOptions(container: HTMLElement, props: RestoreOptionsProps) {
    return mountUpdatingScreen(container, props, state => <RestoreOptions {...state} />);
}

type RestoreRequest = Omit<RestoreOptionsProps, 'change'> & {title: string};
export const restorePrompt = createRef<{choose(request: RestoreRequest): Promise<RestoreChoice | null>}>();

export function RestorePromptHost() {
    const cancel = useRef<(() => void) | null>(null);
    useImperativeHandle(restorePrompt, () => ({
        choose(request) {
            cancel.current?.();
            return new Promise<RestoreChoice | null>(resolve => {
                let selection = request.selected;
                function finish(accepted: boolean) {
                    cancel.current = null;
                    close();
                    resolve(accepted ? selection : null);
                }
                const close = presentDialog({
                    kind: 'confirm', title: request.title,
                    okLabel: request.t('autopilot_restore_confirm'), cancelLabel: request.t('btn_cancel'),
                    message: <RestoreOptions {...request} change={next => { selection = next; }}/>,
                    finish,
                });
                cancel.current = () => finish(false);
            });
        },
    }), []);
    useEffect(() => () => { cancel.current?.(); }, []);
    return null;
}
