import type {CSSProperties,ReactNode} from 'react';
import type {ReviewOperation} from './review';
import {LineIcon} from '../layout/LineIcon';

const badgeLayout:CSSProperties={whiteSpace:'nowrap',display:'inline-flex',alignItems:'center',gap:4};

export type ReviewLabels=Pick<Window['i18n'],'t'|'tp'>;

export function reviewStatus(tx:ReviewOperation,isStatementMode:boolean,labels:ReviewLabels) {
    const isRec=tx.is_reconciled,alreadyRec=tx.already_reconciled;
    let badge:ReactNode;
    let actionText='';
    let actionStyle:CSSProperties={};
    if (isStatementMode && tx.audit_needs_review) {
        const label = labels.t('bank_sync_status_pending_review').replace(/^⚡\s*/, '');
        badge = <span className="badge" style={{...badgeLayout,background:'color-mix(in srgb, var(--warning) 15%, transparent)',color:'#d97706',border:'1px solid color-mix(in srgb, var(--warning) 35%, transparent)',fontWeight:'700'}}><LineIcon name="lightning"/> <span>{label}</span></span>;
        actionText = labels.t('bank_sync_action_pending_review');
        actionStyle = {color:'#d97706',fontWeight:'600'};
    } else if (isStatementMode && tx.audit_status === 'auto_reconciled') {
        const label = labels.t('bank_sync_status_auto_reconciled').replace(/^🤖\s*/, '');
        badge = <span className="badge" style={{...badgeLayout,background:'color-mix(in srgb, var(--success) 15%, transparent)',color:'var(--success)',border:'1px solid color-mix(in srgb, var(--success) 35%, transparent)',fontWeight:'700'}}><LineIcon name="robot"/> <span>{label}</span></span>;
        actionText = labels.t('bank_sync_action_auto_reconciled');
        actionStyle = {color:'var(--success)',fontWeight:'600'};
    } else if (isStatementMode && tx.audit_status === 'auto_committed') {
        const label = labels.t('bank_sync_status_auto_committed').replace(/^🤖\s*/, '');
        badge = <span className="badge" style={{...badgeLayout,background:'rgba(var(--accent-rgb),  0.15)',color:'var(--accent)',border:'1px solid rgba(var(--accent-rgb),  0.35)',fontWeight:'700'}}><LineIcon name="robot"/> <span>{label}</span></span>;
        actionText = labels.t('bank_sync_action_auto_committed');
        actionStyle = {color:'var(--accent)',fontWeight:'600'};
    } else if (isStatementMode && tx.audit_status === 'pending_review') {
        const label = labels.t('bank_sync_status_arbitrage').replace(/^⚡\s*/, '');
        badge = <span className="badge" style={{...badgeLayout,background:'color-mix(in srgb, var(--warning) 15%, transparent)',color:'#d97706',border:'1px solid color-mix(in srgb, var(--warning) 35%, transparent)',fontWeight:'700'}}><LineIcon name="lightning"/> <span>{label}</span></span>;
        actionText = labels.t('review_action_pending');
        actionStyle = {color:'#d97706',fontWeight:'600'};
    } else if (tx.is_dismissed || (isStatementMode && tx.audit_status === 'dismissed')) {
        const badgeLabel = labels.t('bank_sync_status_dismissed');
        const badgeTip = labels.t('bank_sync_dismissed_tooltip');
        badge = <span className="badge" style={{...badgeLayout,background:'var(--bg-surface)',color:'var(--text-muted)',border:'1px solid var(--border-color)',cursor:'help'}} title={badgeTip}>{badgeLabel}</span>;
        actionText = labels.t('bank_sync_action_dismissed');
        actionStyle = {color:'var(--text-muted)'};
    } else if (tx.is_auto_dismissed || (isStatementMode && tx.audit_status === 'auto_dismissed')) {
        const badgeLabel = labels.t('bank_sync_status_conformed_ignored');
        const badgeTip = labels.t('bank_sync_conformed_balance_tip');
        badge = <span className="badge" style={{...badgeLayout,background:'color-mix(in srgb, var(--success) 12%, transparent)',color:'var(--success)',border:'1px solid color-mix(in srgb, var(--success) 35%, transparent)',fontWeight:'600',cursor:'help'}} title={badgeTip}>{badgeLabel}</span>;
        actionText = labels.t('bank_sync_action_conformed_ignored');
        actionStyle = {color:'var(--success)'};
    } else if (isRec && tx.is_orphan_transfer_link) {
        const targetName = tx.orphan_account_name || 'autre compte';
        const badgeLabel = labels.t('bank_sync_orphan_transfer_badge');
        const badgeTip = labels.t('bank_sync_orphan_transfer_tooltip');
        badge = <span className="badge" style={{...badgeLayout,background:'rgba(139, 92, 246, 0.15)',color:'#8b5cf6',border:'1px solid rgba(139, 92, 246, 0.3)',fontWeight:'700',cursor:'help'}} title={badgeTip}><LineIcon name="link"/> <span>{badgeLabel}</span></span>;
        actionText = labels.tp('bank_sync_orphan_transfer_action', { account: targetName });
        actionStyle = {color:'#8b5cf6',fontWeight:'600'};
    } else if (isRec && alreadyRec) {
        if (tx.is_mirror_transfer) {
            const badgeLabel = labels.t('bank_sync_mirror_transfer_badge');
            const badgeTip = labels.t('bank_sync_mirror_transfer_tooltip');
            badge = <span className="badge" style={{...badgeLayout,background:'rgba(var(--accent-rgb), 0.12)',color:'var(--accent)',border:'1px solid rgba(var(--accent-rgb), 0.3)',cursor:'help'}} title={badgeTip}><LineIcon name="link"/> <span>{badgeLabel}</span> <span style={{opacity:'0.8',display:'inline-flex'}}><LineIcon name="info"/></span></span>;
            actionText = labels.t('bank_sync_mirror_transfer_action');
            actionStyle = {color:'var(--text-muted)'};
        } else if (tx.is_coming) {
            const badgeLabel = labels.t('bank_sync_discrepancy_badge');
            const badgeTip = labels.t('bank_sync_discrepancy_tooltip');
            badge = <span className="badge" style={{...badgeLayout,background:'color-mix(in srgb, var(--warning) 15%, transparent)',color:'#d97706',border:'1px solid color-mix(in srgb, var(--warning) 35%, transparent)',fontWeight:'700',cursor:'help'}} title={badgeTip}><LineIcon name="hourglass"/> <span>{badgeLabel}</span></span>;
            actionText = labels.t('bank_sync_discrepancy_action');
            actionStyle = {color:'#d97706',fontWeight:'500'};
        } else {
            const alreadyLabel = labels.t('bank_sync_status_already_reconciled');
            badge = <span className="badge" style={{...badgeLayout,background:'var(--bg-surface)',color:'var(--text-muted)',border:'1px solid var(--border-color)'}}>{alreadyLabel}</span>;
            actionText = labels.t('bank_sync_action_ignored_duplicate');
            actionStyle = {color:'var(--text-muted)'};
        }
    } else if (isRec && !alreadyRec) {
        if (tx.is_coming) {
            const badgeLabel = labels.t('bank_sync_coming_to_reconcile');
            const badgeTip = labels.t('bank_sync_coming_to_reconcile_tooltip');
            badge = <span className="badge" style={{...badgeLayout,background:'color-mix(in srgb, var(--warning) 15%, transparent)',color:'#d97706',border:'1px solid color-mix(in srgb, var(--warning) 35%, transparent)',fontWeight:'700',cursor:'help'}} title={badgeTip}><span>{badgeLabel}</span></span>;
            actionText = labels.t('bank_sync_action_coming_matched');
            actionStyle = {color:'#d97706',fontWeight:'500'};
        } else {
            const reconLabel = labels.t('bank_sync_status_to_reconcile');
            badge = <span className="badge" style={{...badgeLayout,background:'var(--color-income, #10b981)',color:'white',fontWeight:'700'}}>{reconLabel}</span>;
            actionText = labels.t('bank_sync_action_will_reconcile');
            actionStyle = {color:'var(--color-income, #10b981)'};
        }
    } else if (!isRec && tx.is_coming) {
        const badgeLabel = labels.t('bank_sync_coming_new');
        badge = <span className="badge" style={{...badgeLayout,background:'rgba(var(--accent-rgb),  0.15)',color:'var(--accent)',border:'1px solid rgba(var(--accent-rgb),  0.3)',fontWeight:'700'}}><span>{badgeLabel}</span></span>;
        actionText = labels.t('bank_sync_action_coming_new');
        actionStyle = {color:'var(--accent)'};
    } else {
        const newLabel = labels.t('bank_sync_status_to_add');
        badge = <span className="badge" style={{...badgeLayout,background:'var(--color-expense, var(--accent))',color:'white',fontWeight:'700'}}>{newLabel}</span>;
        actionText = labels.t('bank_sync_action_new_operation');
        actionStyle = {color:'var(--color-expense, var(--accent))'};
    }
    return {badge,actionText,actionStyle};
}

// Les libellés traduits commencent par un emoji : on l'enlève et on met l'icône au trait correspondante
const withoutEmoji=(text:string)=>text.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u,'');

export function SmartBadge({tx,onHelp,labels}:{tx:ReviewOperation;onHelp():void;labels:ReviewLabels}) {
    if(tx._ai_analyzing) return <span className="badge smart-label-origin-badge review-smart-badge-analyzing" style={{background:'rgba(236,72,153,0.15)',color:'#ec4899',border:'1px solid rgba(236,72,153,0.4)'}} title={labels.t('smart_review_badge_analyzing_tip')}><LineIcon name="brain"/> <span>{withoutEmoji(labels.t('smart_review_badge_analyzing'))}</span></span>;
    const conf=typeof tx.smart_confidence==='number' ? Math.round(tx.smart_confidence*100) : 100;
    let badgeText='',badgeTip='',badgeBg='',badgeColor='',badgeBorder='',badgeIcon='lightbulb';
    if (tx.smart_is_new_category) {
        badgeText = labels.t('smart_review_badge_new_cat');
        badgeIcon = 'sparkle';
        badgeTip = labels.t('smart_review_badge_new_cat_tip');
        badgeBg = 'rgba(236, 72, 153, 0.15)';
        badgeColor = '#ec4899';
        badgeBorder = 'rgba(236, 72, 153, 0.35)';
    } else if (tx.smart_is_fallback || tx.smart_source === 'fallback') {
        badgeText = labels.t('smart_review_badge_fallback_cat');
        badgeIcon = 'folder-simple';
        badgeTip = labels.t('smart_review_badge_fallback_cat_tip');
        badgeBg = 'rgba(107, 114, 128, 0.15)';
        badgeColor = 'var(--text-muted, #9ca3af)';
        badgeBorder = 'rgba(107, 114, 128, 0.35)';
    } else if (tx.smart_is_manual) {
        badgeText = labels.t('smart_review_badge_manual');
        badgeIcon = 'shield-check';
        badgeTip = labels.t('smart_review_badge_manual_tip');
        badgeBg = 'color-mix(in srgb, var(--success) 12%, transparent)';
        badgeColor = 'var(--success)';
        badgeBorder = 'color-mix(in srgb, var(--success) 35%, transparent)';
    } else if (tx.smart_is_multi_category || tx.smart_source === 'multi_category') {
        badgeText = labels.t('smart_review_badge_multi');
        badgeIcon = 'list-bullets';
        badgeTip = labels.t('smart_review_badge_multi_tip');
        badgeBg = 'rgba(168, 85, 247, 0.12)';
        badgeColor = '#a855f7';
        badgeBorder = 'rgba(168, 85, 247, 0.35)';
    } else if (tx.smart_is_provisional) {
        badgeText = labels.t('smart_review_badge_provisional');
        badgeIcon = 'warning';
        badgeTip = labels.t('smart_review_badge_provisional_tip');
        badgeBg = 'color-mix(in srgb, var(--warning) 12%, transparent)';
        badgeColor = '#d97706';
        badgeBorder = 'color-mix(in srgb, var(--warning) 35%, transparent)';
    } else if (tx.smart_source === 'rule') {
        badgeText = labels.t('smart_review_badge_learned');
        badgeIcon = 'robot';
        badgeTip = labels.t('smart_review_badge_learned_tip');
        badgeBg = 'rgba(var(--accent-rgb),  0.12)';
        badgeColor = 'var(--accent)';
        badgeBorder = 'rgba(var(--accent-rgb),  0.35)';
    } else if (tx.smart_source === 'ai') {
        badgeText = labels.tp('smart_review_badge_ai', { confidence: conf });
        badgeIcon = 'sparkle';
        badgeTip = labels.tp('smart_review_badge_ai_tip', { confidence: conf });
        badgeBg = 'rgba(236, 72, 153, 0.12)';
        badgeColor = '#ec4899';
        badgeBorder = 'rgba(236, 72, 153, 0.35)';
    } else if (tx.smart_source === 'history') {
        badgeText = labels.tp('smart_review_badge_history', { confidence: conf });
        badgeIcon = 'clock-counter-clockwise';
        badgeTip = labels.tp('smart_review_badge_history_tip', { confidence: conf });
        badgeBg = 'rgba(14, 165, 233, 0.12)';
        badgeColor = '#0ea5e9';
        badgeBorder = 'rgba(14, 165, 233, 0.35)';
    } else {
        badgeText = labels.tp('smart_review_badge_fallback', { confidence: conf });
        badgeTip = labels.t('smart_review_badge_fallback_tip');
        badgeBg = 'rgba(107, 114, 128, 0.12)';
        badgeColor = 'var(--text-muted, #9ca3af)';
        badgeBorder = 'rgba(107, 114, 128, 0.3)';
    }


    return <button type="button" className="badge smart-label-origin-badge" style={{background:badgeBg,color:badgeColor,border:'1px solid '+badgeBorder,fontFamily:'inherit'}}
        title={badgeTip} onClick={onHelp}><LineIcon name={badgeIcon}/> <span>{withoutEmoji(badgeText)}</span></button>;
}
