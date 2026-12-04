import {useEffect, useRef, useState} from 'react';
import {aiPromptSettings, type PromptKind, type PromptPreview} from './aiPromptSettings';

import {interpolate} from '../locale/I18nManager';

const roles = ['advisor', 'simulator', 'alerts', 'optimizer', 'budget_planner', 'forecaster', 'auditor'];

export function AiPromptEditor({t, lang, config, onSaved, service = aiPromptSettings, notify = showToast}: {
    onSaved(key: string, value: string): void;
    service?: typeof aiPromptSettings;
    notify?: (message: string, kind: 'success' | 'error') => void;
    t(key: string): string;
    lang: string;
    config: Record<string, string>;
}) {
    const [defaults, setDefaults] = useState<Record<PromptKind, string>>({personality: '', guide: ''});
    const [drafts, setDrafts] = useState<Partial<Record<PromptKind, string>>>({});
    const [role, setRole] = useState('advisor');
    const [preview, setPreview] = useState<PromptPreview | 'loading' | 'error'>();
    const [pending, setPending] = useState<PromptKind | null>(null);
    const previewRequest = useRef(0);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        let current = true;
        service.defaults(lang).then(data => {
            if (current) setDefaults(data);
        }).catch(error => console.error("Échec du chargement des consignes IA", error));
        return () => { current = false; mounted.current = false; previewRequest.current++; };
    }, [lang, service]);

    function text(kind: PromptKind) {
        return drafts[kind] ?? (config[aiPromptSettings.key(kind, lang)]?.trim() || defaults[kind]);
    }
    async function save(kind: PromptKind, restore = false) {
        setPending(kind);
        try {
            const defaultText = defaults[kind] || (await service.defaults(lang))[kind];
            const value = restore ? defaultText : text(kind).trim();
            const stored = value === defaultText.trim() ? '' : value;
            await service.save(kind, lang, stored);
            onSaved(service.key(kind, lang), stored);
            if (!mounted.current) return;
            setDrafts(previous => ({...previous, [kind]: value || defaultText}));
            notify(t(kind === 'guide' ? 'config_ai_guide_saved' : 'config_ai_personality_saved'), 'success');
        } catch (error) {
            console.error("Échec de l’enregistrement des consignes IA", error);
            if (mounted.current) notify(t('config_ai_personality_error'), 'error');
        } finally {
            if (mounted.current) setPending(null);
        }
    }
    async function loadPreview() {
        const request = ++previewRequest.current;
        setPreview('loading');
        try {
            const result = await service.preview(role, lang);
            if (request === previewRequest.current) setPreview(result);
        } catch {
            if (request === previewRequest.current) setPreview('error');
        }
    }
    const editor = (kind: PromptKind, rows: number) => <textarea id={'conf_ai_' + kind}
        className="inline-input config-prompt-textarea" rows={rows} disabled={pending === kind} spellCheck={false} aria-label={t('config_ai_' + kind + '_label')}
        value={text(kind)} onChange={event => {
            const value = event.currentTarget.value;
            setDrafts(previous => ({...previous, [kind]: value}));
        }} />;
    const buttons = (kind: PromptKind) => <div className="config-chip-row">
        <button type="button" className="btn btn-primary" disabled={pending !== null} onClick={() => void save(kind)}>{t('config_ai_personality_save')}</button>
        <button type="button" className="btn btn-secondary" disabled={pending !== null} onClick={() => void save(kind, true)}>{t('config_ai_personality_restore')}</button>
    </div>;
    const total = typeof preview === 'object' ? preview.prompt_tokens + preview.tools_tokens : 0;

    return <>
        <div className="config-field">
            <label className="config-label" htmlFor="conf_ai_personality">{t('config_ai_personality_label')}</label>
            {editor('personality', 9)}
            <p className="config-help">{t('config_ai_personality_help')}</p>
        </div>
        {buttons('personality')}
        <details className="config-collapse">
            <summary>{t('config_ai_guide_label')}</summary>
            <div className="config-field">
                {editor('guide', 12)}
                <p className="config-help">{t('config_ai_guide_help')}</p>
            </div>
            {buttons('guide')}
        </details>
        <h4 className="config-group-title">{t('config_ai_preview_title')}</h4>
        <p className="config-help">{t('config_ai_preview_help')}</p>
        <div className="flex-row-mobile-col config-field-row">
            <div className="config-field">
                <label className="config-label" htmlFor="conf_ai_preview_role">{t('config_ai_preview_role')}</label>
                <select id="conf_ai_preview_role" className="inline-input" value={role} onChange={event => {
                    previewRequest.current++;
                    setRole(event.currentTarget.value);
                    setPreview(undefined);
                }}>
                    {roles.map(value => <option key={value} value={value}>{t('config_ai_role_' + value)}</option>)}
                </select>
            </div>
            <button type="button" className="btn btn-secondary config-field-action" disabled={preview === 'loading'} onClick={loadPreview}>
                {t('config_ai_preview_btn')}
            </button>
        </div>
        <div id="aiPromptPreview" className="config-prompt-preview" aria-live="polite">
            {preview === 'loading' && <p className="config-help">{t('config_ai_preview_loading')}</p>}
            {preview === 'error' && <p className="config-status is-error">{t('config_ai_preview_error')}</p>}
            {typeof preview === 'object' && <>
                <p className={'config-status ' + (total > preview.num_ctx * 0.6 ? 'is-error' : 'is-ok')}>
                    {interpolate(t('config_ai_preview_tokens'), {prompt: preview.prompt_tokens, tools: preview.tools_tokens, total, ctx: preview.num_ctx})}
                </p>
                {preview.layers.map(layer => <details key={layer.id} className="config-collapse">
                    <summary>{t('config_ai_layer_' + layer.id)} · {layer.tokens} tokens</summary>
                    <pre className="config-prompt-pre">{layer.text}</pre>
                </details>)}
            </>}
        </div>
    </>;
}
