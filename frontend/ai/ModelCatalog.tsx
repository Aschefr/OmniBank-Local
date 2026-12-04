import {useState} from 'react';
import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import {modelStudy as study, type Task} from './modelStudy';
import type {Preset, PickerState, modelPicker} from './modelPicker';

type RankedModel = ReturnType<typeof study.rank>['rows'][number];
type Formatters = {t: typeof modelPicker._t; num: typeof modelPicker._num};
interface Props extends Formatters {
    state: PickerState;
    pick(name: string): void;
    pull(name: string): void;
}
function Study({preset, open, onToggle, tierLabel, t, num}: Formatters & {
    preset: Preset; open: boolean; onToggle(open: boolean): void; tierLabel: Record<string,string>;
}) {
    const { rows, perCard, precision } = study.rank();
    const labels: Record<string,string> = Object.assign({
        alternative: t('ai_models_tier_alternative', 'Alternative'),
        rejected: t('ai_models_tier_rejected', 'Non retenu')
    }, tierLabel);
    const dash = '—';
    const lastCard = study.RULES.cards[study.RULES.cards.length - 1];
    const card = (c: number | null) => c == null ? dash
        : c === lastCard ? t('ai_models_study_card_max', '24 Go et plus')
        : t('ai_models_study_gb', '{gb} Go', { gb: c });
    const vram = (m: RankedModel) => m.vram == null ? dash : m.quant
        ? t('ai_models_study_gb_quant', '{gb} Go · {q}', { gb: num(m.vram, 1), q: m.quant })
        : t('ai_models_study_gb', '{gb} Go', { gb: num(m.vram, 1) });
    const sub = (m: RankedModel) => {
        if (m.excluded) {
            const why = t(`ai_models_study_why_${m.excluded}`, `${m.excluded} {n}`, { n: study.worst(m[m.excluded]) });
            return `${labels.rejected} · ${why}`;
        }
        if (m.tier) return labels[m.tier] || m.tier;
        return m.seconds >= study.RULES.maxSeconds ? t('ai_models_study_too_slow', 'trop lent') : '';
    };
    // Détail des tâches, dans l'ordre de leur poids : la note résume, elle ne cache pas ce qui la compose
    const tasks = [...study.tasks].sort((a, b) => study.WEIGHTS[b] - study.WEIGHTS[a]);
    const taskName: Record<Task,[string,string]> = { chat: ['ai_models_study_col_chat', 'Conseiller'], real: ['ai_models_study_col_real', 'Vrai relevé'],
        labels: ['ai_models_study_col_labels', 'Libellés'], grouping: ['ai_models_study_col_grouping', 'Enveloppes'] };
    // Passages : le pire et le meilleur, ou un seul chiffre quand ils sont tous égaux
    const range = (passes: number[]) => {
        const a = Math.min(...passes), b = Math.max(...passes);
        return a === b ? num(a) : `${num(a)}–${num(b)}`;
    };
    const settingVals = { temp: num(preset.temperature ?? 0.2), ctx: Math.round((preset.num_ctx || 32768) / 1024) + 'K',
        question: num(precision.question), margin: num(precision.note, 1), questions: study.RULES.tieQuestions };
    const items = (keys: string[]) => keys.map(key => {
        const label = t(key, '', settingVals);
        return label && <li key={key}>{label.split(/<code>(.*?)<\/code>/g).map((part, index) =>
            index % 2 ? <code key={index}>{part}</code> : part)}</li>;
    });
    const rules = items(['ai_models_study_rule_excluded', 'ai_models_study_rule_tiers', 'ai_models_study_rule_tie', 'ai_models_study_legend']);
    const settings = items(['ai_models_study_set_ctx', 'ai_models_study_set_temp', 'ai_models_study_set_think']);
    return <details className="config-collapse amp-study" open={open} onToggle={event => onToggle(event.currentTarget.open)}>
        <summary>{t('ai_models_study_title', 'Comment ces modèles ont été choisis')}</summary>
        <div className="amp-study-body">
            <div className="amp-note">{t('ai_models_study_method', '')}</div>
            <div className="amp-study-scroll">
                <table>
                    <thead><tr>
                        <th scope="col" className="amp-col-model">{t('ai_models_study_col_model', 'Modèle')}</th>
                        <th scope="col" className="amp-col-score">{t('ai_models_study_col_note', 'Note')}<small>/10</small></th>
                        {tasks.map(k => <th key={k} scope="col">{t(...taskName[k])}<small>{t('ai_models_study_weight', '/{max} · {w} %', {max:study.TOTALS[k], w:Math.round(study.WEIGHTS[k]*100)})}</small></th>)}
                        <th scope="col">{t('ai_models_study_col_card', 'Carte minimale')}</th>
                        <th scope="col">{t('ai_models_study_col_vram', 'Mémoire')}</th>
                        <th scope="col">{t('ai_models_study_col_time', 'Réponse')}</th>
                    </tr></thead>
                    <tbody>{rows.map(m => <tr key={m.name} className={m.excluded ? 'is-rejected' : m.tier ? 'is-tier' : ''}>
                        <td className="amp-col-model"><code>{m.name}</code>{sub(m) && <small>{sub(m)}</small>}</td>
                        <td className="amp-col-score">{num(m.note,1)}</td>
                        {tasks.map(k => <td key={k} className={m.excluded === k ? 'is-bad' : ''}>{range(m[k])}</td>)}
                        <td>{card(m.card)}</td><td>{vram(m)}</td>
                        <td>{t('ai_models_study_seconds','{s} s',{s:num(m.seconds)})}</td>
                    </tr>)}</tbody>
                </table>
            </div>
            <div className="amp-note">{t('ai_models_study_precision', '', settingVals)}</div>
            <ul>{rules}</ul>
            <div className="amp-study-sub">{t('ai_models_study_cards_title', 'Votre carte graphique → modèle conseillé')}</div>
            <table className="amp-cards">
                <thead><tr>
                    <th scope="col">{t('ai_models_study_cards_col_card', 'Carte graphique')}</th>
                    <th scope="col">{t('ai_models_study_cards_col_model', 'Modèle conseillé')}</th>
                </tr></thead>
                <tbody>{perCard.map(p => <tr key={p.card}><td>{card(p.card)}</td><td>{p.model ? <code>{p.model}</code> : dash}</td></tr>)}</tbody>
            </table>
            <div className="amp-note">{t('ai_models_study_cards_note', '')}</div>
            <div className="amp-study-sub">{t('ai_models_study_settings_title', 'Et les réglages conseillés')}</div>
            <ul>{settings}</ul>
        </div>
    </details>;
}
export function ModelCatalog({state, t, num, pick, pull}: Props) {
    const [studyOpen,setStudyOpen]=useState(false);
    const {models, downloadable} = state.catalog;
    if (!models?.length) return null;
    const tiers: Record<string,string> = {
        minimum: t('ai_models_tier_minimum', 'Minimum'),
        recommended: t('ai_models_tier_recommended', 'Recommandé'),
        top: t('ai_models_tier_top', 'Top qualité'),
    };
    const preset = (model: Preset) => ({temp:num(model.temperature), ctx:Math.round(model.num_ctx / 1024) + 'K'});
    function controls(model: Preset, current: boolean) {
        if (model.downloading) return <>
            <div className="amp-bar" role="progressbar" aria-valuenow={model.percent} aria-valuemin={0} aria-valuemax={100}>
                <span style={{width: model.percent + '%'}}/>
            </div>
            <div className="amp-note">{t('ai_models_downloading', 'Téléchargement : {p} %', {p:model.percent})}</div>
        </>;
        if (model.installed && current) {
            const settings = state.opts.settings?.();
            const changed = settings && !isNaN(settings.temperature) && !isNaN(settings.num_ctx) &&
                (Math.abs(settings.temperature - model.temperature) > 1e-6 || settings.num_ctx !== model.num_ctx);
            return <><div className="amp-current">✓ {t('ai_models_in_use', 'En service')}</div>
                {changed && <button className="amp-btn" type="button" onClick={() => pick(model.name)}>
                    {t('ai_models_reapply', 'Remettre ses réglages ({temp} · {ctx})', preset(model))}
                </button>}</>;
        }
        if (model.installed || downloadable) {
            return <button className={'amp-btn ' + (model.tier === 'recommended' ? 'primary' : '')} type="button"
                onClick={() => model.installed ? pick(model.name) : pull(model.name)}>
                {model.installed ? t('ai_models_use', 'Utiliser') :
                    t('ai_models_get', 'Télécharger ({gb} Go)', {gb:num(model.size_gb)})}
            </button>;
        }
        const [before, after] = t('ai_models_manual', 'À installer sur le serveur : {cmd}', {cmd:'{cmd}'}).split('{cmd}');
        return <div className="amp-note">{before}{after !== undefined && <code>ollama pull {model.name}</code>}{after}</div>;
    }
    return <><div className="amp-grid">{models.map(model => {
        const current = state.opts.current === model.name;
        return <div key={model.name} className={'amp-card tier-' + model.tier + (current ? ' is-current' : '')}>
            <div className="amp-tier">{tiers[model.tier] || model.tier}</div>
            <div className="amp-name">{model.name}</div>
            <ul className="amp-facts">
                <li>{t('ai_models_vram', 'Mémoire graphique : environ {gb} Go', {gb:num(model.vram_gb)})}</li>
                <li>{t('ai_models_speed', 'Réponse du conseiller : environ {s} s', {s:model.typical_seconds})}</li>
                <li>{t('ai_models_download', 'Téléchargement : {gb} Go', {gb:num(model.size_gb)})}</li>
            </ul>
            <div className="amp-actions">{controls(model,current)}
                {model.error && <div className="amp-error">{t('ai_models_pull_failed', 'Échec du téléchargement : {e}', {e:model.error})}</div>}
            </div>
        </div>;
    })}</div>
        <div className="amp-note">{t('ai_models_settings_note', 'Choisir un modèle règle aussi sa température ({temp}) et son contexte ({ctx}). Mesuré sur une carte graphique de 24 Go ; sans carte graphique, comptez plusieurs fois plus long.', preset(models[0]))}</div>
        {state.opts.showStudy && <Study preset={models[0]} open={studyOpen} onToggle={setStudyOpen} tierLabel={tiers} t={t} num={num}/>}
    </>;
}

export function renderModelCatalog(host: HTMLElement, props: Props | null) {
    flushSync(() => containerRoot(host).render(props && <ModelCatalog {...props}/>));
}
