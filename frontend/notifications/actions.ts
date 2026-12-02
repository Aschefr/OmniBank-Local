import {noticeLink,type Notice} from './presentation';

export function noticeAction(n:Notice,aiReady:boolean) {
    if (n.type === 'ai_report') return aiReady ? 'report' : null;
    if (!n.link_data) return null;
    const link = noticeLink(n.link_data);
    if (link.session_id) return 'chat';
    if (n.type === 'bank_sync_2fa' || link.action === 'bank_sync_2fa') return 'phone';
    if (link.action === 'unlock_vault' || (n.type === 'bank_sync_error' &&
        /mot de passe|password|coffre|vault|verrouill|identifiant/i.test(link.error || n.content || ''))) return 'vault';
    if (link.view === 'autopilot' && link.action === 'open_feed') return 'autopilot';
    if (link.action === 'open_pending' || link.action === 'last_statement' || (link.matches ?? 0)>0 || (link.new_txs ?? 0)>0 ||
        (n.type === 'autopilot' && ((link.auto_reconciled ?? 0)>0 || (link.auto_committed ?? 0)>0))) return 'review';
    if (link.view === 'autopilot' || n.type === 'autopilot') return 'autopilot';
    if (n.type === 'bank_sync_error') return 'connections';
    if (link.view === 'accounts' || link.view === 'accounts_manager' || link.action === 'bank_sync') return 'accounts';
    return null;
}

export function noticeSummary(text:string) {
    let content = text;
    if (text.includes('"summary"') || /^\s*(?:\{|```)/.test(text)) {
        try {
            const report = JSON.parse(text.replace(/```(?:json)?/g,'').trim());
            if (typeof report?.summary === 'string' && report.summary) content = report.summary;
        } catch {
            content = text.match(/"summary"\s*:\s*"([^"]+)"/)?.[1] || text;
        }
    }
    return content.replace(/\\n/g,'\n').trim();
}
