import {api} from './api';

/**
 * Flux d'événements du serveur (relevé bancaire, test de connexion).
 * Un EventSource ne peut pas ajouter d'en-têtes : derrière Cloudflare Access, Cloudflare le refuse avant
 * même le serveur. Dans ce cas seulement, le flux est lu en fetch avec les en-têtes du jeton. Seules les
 * parties d'EventSource dont l'appli se sert sont reprises : événements nommés, `error`, `close()`.
 */
export function openEventStream(url: string): EventSource {
    const cfHeaders = api.getCfAccessHeaders(url);
    if (!Object.keys(cfHeaders).length) return new EventSource(url);
    return new FetchEventStream(url, cfHeaders) as unknown as EventSource;
}

class FetchEventStream extends EventTarget {
    readyState = 0;
    private controller = new AbortController();

    constructor(url: string, headers: Record<string, string>) {
        super();
        void this.read(url, headers);
    }

    close() {
        this.readyState = 2;
        this.controller.abort();
    }

    private fail() {
        if (this.readyState === 2) return;
        this.readyState = 2;
        this.dispatchEvent(new Event('error'));
    }

    private async read(url: string, headers: Record<string, string>) {
        try {
            const fetchFn = window._originalFetch || window.fetch;
            const response = await fetchFn(url, {headers: {...headers, Accept: 'text/event-stream'}, signal: this.controller.signal});
            if (!response.ok || !response.body) return this.fail();
            this.readyState = 1;
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            for (;;) {
                const {done, value} = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, {stream: true}).replace(/\r\n?/g, '\n');
                let end;
                while ((end = buffer.indexOf('\n\n')) >= 0) {
                    this.dispatchBlock(buffer.slice(0, end));
                    buffer = buffer.slice(end + 2);
                }
            }
            // Fin du flux sans close() de l'appli : comme EventSource, on le signale par `error`
            this.fail();
        } catch {
            this.fail();
        }
    }

    private dispatchBlock(block: string) {
        if (this.readyState === 2) return;
        let type = 'message';
        const data: string[] = [];
        for (const line of block.split('\n')) {
            if (!line || line.startsWith(':')) continue;
            const colon = line.indexOf(':');
            const field = colon < 0 ? line : line.slice(0, colon);
            const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
            if (field === 'event') type = value;
            else if (field === 'data') data.push(value);
        }
        if (!data.length) return;
        this.dispatchEvent(new MessageEvent(type, {data: data.join('\n')}));
    }
}
