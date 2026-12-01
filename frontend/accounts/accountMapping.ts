export function accountMapping(raw: unknown): Record<string, string | number> {
    if (typeof raw === 'string') {
        try { raw = JSON.parse(raw); } catch { return {}; }
    }
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw).filter(([, id]) => typeof id === 'number' || typeof id === 'string'));
}
