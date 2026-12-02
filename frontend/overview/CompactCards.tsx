import { renderContainer } from '../containerRoot';
import type { WidgetStatus } from './cockpitAutopilot';

export interface CardBadge { className: string; label: string; title?: string }
export interface CompactCard {
    id: 'accounts' | 'projection' | 'audit' | 'dashboard'; icon: string; title: string; tooltip?: string;
    value: string | number; color?: string; subtitle: string; badge?: CardBadge; extra?: { text: string; title: string };
    open(): void;
}
export interface PilotBadge {
    status: WidgetStatus | null; open(locked: boolean): void; t(key: string, fallback: string): string;
}
function AutopilotBadge({ status, open, t }: PilotBadge) {
    if (!status) return <span id="ovCockpitApBadge" />;
    const enabled = !!status.is_enabled;
    const locked = enabled && !status.vault_unlocked && status.bank_auto_sync_enabled !== false;
    const badgeClass = enabled ? (locked ? 'badge-warning' : 'badge-active') : 'badge-inactive';
    const dotClass = enabled ? (locked ? 'warning' : 'active') : 'inactive';
    const label = enabled
        ? (locked ? t('cockpit_ap_active_vault_locked', 'Actif · 🔒 Verrouillé') : t('cockpit_ap_active', 'Actif'))
        : t('cockpit_ap_inactive', 'Veille');
    const tooltip = locked
        ? t('cockpit_ap_vault_locked_tooltip', 'Auto-Pilote actif mais coffre-fort verrouillé : les relevés bancaires automatiques sont suspendus. Cliquez pour déverrouiller.')
        : (enabled ? t('cockpit_ap_active_tooltip', 'Auto-Pilote actif : surveillance et automatisations opérationnelles.') : t('cockpit_ap_inactive_tooltip', 'Auto-Pilote en veille.'));
    return <span id="ovCockpitApBadge" data-opens-popover="1" className={'cockpit-card-badge ' + badgeClass}
        title={tooltip} role="button" tabIndex={0} onClick={e => { e.stopPropagation(); open(locked); }}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(locked); } }}>
        <span className={'cockpit-ap-dot ' + dotClass} /> <span>{label}</span>
    </span>;
}
interface Props { cards: CompactCard[]; pilot?: PilotBadge }
export function CompactCards({ cards, pilot }: Props) {
    return <>{cards.map(card => <div key={card.id} className="cockpit-compact-card clickable" title={card.tooltip}
        role="button" tabIndex={0} aria-label={card.title} onClick={card.open}
        onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); card.open(); } }}>
        <div className="cockpit-card-header"><div className="cockpit-card-title">
            <span className="cockpit-card-icon">{card.icon}</span> <span>{card.title}</span></div>
            {card.badge && <span className={'cockpit-card-badge ' + card.badge.className} title={card.badge.title}
                style={{ fontSize: 10, padding: '2px 7px' }}>{card.badge.label}</span>}
            {card.id === 'dashboard' && pilot && <AutopilotBadge {...pilot} />}
        </div>
        <div className={['cockpit-card-value', card.id !== 'dashboard' && 'privacy-blur', card.color].filter(Boolean).join(' ')}>{card.value}</div>
        <div className="cockpit-card-sub">{card.subtitle}</div>
        {card.extra && <div className="cockpit-card-sub-extra privacy-blur" title={card.extra.title}>{card.extra.text}</div>}
        {card.id !== 'projection' && <span className="cockpit-card-arrow">→</span>}
    </div>)}</>;
}

const models = new WeakMap<HTMLElement, Props>();
export function mountCompactCards(host: HTMLElement, props: Props) {
    models.set(host, props);
    renderContainer(host, <CompactCards {...props} />);
}
export function refreshCompactBadge(host: HTMLElement | null, status: WidgetStatus | null) {
    const model = host && models.get(host);
    if (host && model?.pilot) mountCompactCards(host, { ...model, pilot: { ...model.pilot, status } });
}
