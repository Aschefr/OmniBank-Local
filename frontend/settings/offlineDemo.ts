// Mode démo hors ligne des applis mobiles : rejoue les réponses du jeu de démo enregistrées par
// scripts/record_mobile_demo.cjs (resources/mobile-demo/snapshot.json, copié dans www/demo/).
// Les lectures renvoient l'instantané ; les écritures ne changent rien et un message le rappelle.

interface DemoSnapshot {recorded_at: string; responses: Record<string, unknown>}

const NOISE_PARAMS = new Set(['_t', '_', 't', 'ts', 'v', 'nocache']);
let snapshot: Promise<DemoSnapshot> | null = null;
let lastWriteNotice = 0;
// Requêtes POST qui ne modifient rien (calcul du Simulateur, page Auto-Pilote vue) : pas de message « non enregistré »
const silentPosts = new Set(['/api/simulator/run', '/api/autopilot/mark-visited']);
// Messages échangés dans le chat pendant la démo (perdus au redémarrage)
const chatHistory: Record<string, ReturnType<typeof chatEntry>[]> = {};
let chatId = 0;

function chatEntry(role: 'user' | 'assistant', content: string) {
    return {id: ++chatId, role, content, timestamp: new Date().toISOString(), entity_snapshots: null,
        applied_actions: [], variants: null, active_variant_index: 0};
}

function loadSnapshot(): Promise<DemoSnapshot> {
    const fetchFn = window._originalFetch || window.fetch;
    const empty = {recorded_at: '', responses: {}};
    return snapshot ??= fetchFn('demo/snapshot.json')
        .then(res => res.ok ? res.json() as Promise<DemoSnapshot> : empty)
        .catch(() => empty);
}

export function demoKey(method: string, urlStr: string) {
    const url = new URL(urlStr, 'http://demo.invalid');
    const params = [...url.searchParams.entries()]
        .filter(([key]) => !NOISE_PARAMS.has(key))
        .sort(([a], [b]) => a.localeCompare(b));
    const query = params.length ? '?' + new URLSearchParams(params).toString() : '';
    return {path: `${method} ${url.pathname}`, full: `${method} ${url.pathname}${query}`};
}

/** Réponse enregistrée : même adresse, sinon même route avec d'autres paramètres (dates, filtres). */
export function findDemoResponse(responses: Record<string, unknown>, method: string, urlStr: string) {
    const {path, full} = demoKey(method, urlStr);
    if (full in responses) return {found: true, body: responses[full]};
    const alternates = [path, path.endsWith('/') ? path.slice(0, -1) : path + '/'];
    const near = Object.keys(responses).find(key => alternates.some(p => key === p || key.startsWith(p + '?')));
    return near ? {found: true, body: responses[near]} : {found: false, body: {}};
}

export async function demoResponse(urlStr: string, config: RequestInit = {}) {
    const method = (config.method || 'GET').toUpperCase();
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
        status,
        headers: {'Content-Type': 'application/json'},
    });

    // Chat : l'assistant tourne sur le serveur de l'utilisateur, la démo le dit dans la conversation
    const pathname = new URL(urlStr, 'http://demo.invalid').pathname;
    const chatMessage = pathname.match(/^\/api\/chat\/sessions\/([^/]+)\/message$/);
    if (method === 'POST' && chatMessage) {
        const reply = window.i18n.t('server_demo_chat_reply');
        let question = '';
        try { question = String(JSON.parse(String(config.body)).content ?? ''); } catch {}
        const list = chatHistory[chatMessage[1]] ??= [];
        list.push(chatEntry('user', question), chatEntry('assistant', reply));
        const body = `data: ${JSON.stringify({content: reply})}\n\ndata: [DONE]\n\n`;
        return new Response(body, {status: 200, headers: {'Content-Type': 'text/event-stream'}});
    }
    if (method !== 'GET' && method !== 'HEAD') {
        // Après le message de l'écran lui-même (« Opération mise à jour »…), au plus toutes les 8 s
        if (!pathname.startsWith('/api/chat/') && !silentPosts.has(pathname) && Date.now() - lastWriteNotice > 8000 && typeof showToast === 'function') {
            lastWriteNotice = Date.now();
            setTimeout(() => showToast(window.i18n.t('server_demo_write_ignored'), 'info', 6000), 400);
        }
        return json({ok: true, demo: true});
    }
    const {responses} = await loadSnapshot();
    const {found, body} = findDemoResponse(responses, 'GET', urlStr);
    if (!found) console.warn('[Démo] réponse non enregistrée :', demoKey('GET', urlStr).full);
    const chatMessages = pathname.match(/^\/api\/chat\/sessions\/([^/]+)\/messages$/);
    if (chatMessages && chatHistory[chatMessages[1]] && body && typeof body === 'object') {
        return json({...body, messages: chatHistory[chatMessages[1]]});
    }
    return json(body);
}
