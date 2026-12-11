import {IconText} from '../layout/IconText';
interface Result {source:string; is_gateway?:boolean; is_manual?:boolean; confidence?:number}
const colors = {
    blue: ['rgba(14, 165, 233, 0.15)', '#0ea5e9'],
    green: ['color-mix(in srgb, var(--success) 15%, transparent)', 'var(--success)'],
    accent: ['rgba(var(--accent-rgb),  0.15)', 'var(--accent)'],
    pink: ['rgba(236, 72, 153, 0.15)', '#ec4899'],
    purple: ['rgba(168, 85, 247, 0.15)', '#a855f7'],
    red: ['color-mix(in srgb, var(--danger) 15%, transparent)', 'var(--danger)'],
    amber: ['color-mix(in srgb, var(--warning) 15%, transparent)', '#d97706'],
    muted: ['rgba(107, 114, 128, 0.15)', 'var(--text-muted)'],
};
function badge(result: Result, gatewayLabel: string): [keyof typeof colors, string] {
    const confidence = Math.round((result.confidence ?? 0) * 100) + '%';
    if (result.is_gateway) return ['blue', '💳 ' + gatewayLabel];
    switch (result.source) {
        case 'rule': return result.is_manual ? ['green','🛡️ Règle manuelle'] : ['accent','🤖 Règle apprise'];
        case 'history': return ['blue', `🕒 Historique (${confidence})`];
        case 'ai': return ['pink', `🤖 Inférence IA (${confidence})`];
        case 'multi_category': return ['purple','🔀 Caméléon natif'];
        case 'ignored': return ['red','🚫 Motif ignoré'];
        case 'fallback': return ['amber', `🛡️ Filet de sécurité (${confidence})`];
        default: return ['muted','❓ Aucun match (0%)'];
    }
}
export function SmartLabelSource({result,gatewayLabel}: {result:Result;gatewayLabel:string}) {
    const [tone, text] = badge(result,gatewayLabel);
    const [background,color] = colors[tone];
    return <span className="badge" style={{background,color,fontWeight:700}}><IconText text={text}/></span>;
}
