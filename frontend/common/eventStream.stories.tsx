import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, waitFor} from 'storybook/test';
import {api} from './api';
import {openEventStream} from './eventStream';

function StreamExample() {
    return <output>Flux</output>;
}

export default {title:'Commun/Flux d\'événements', component:StreamExample} satisfies Meta<typeof StreamExample>;

/** Derrière Cloudflare Access, le flux part en fetch avec le jeton et les événements nommés arrivent. */
export const CloudflareStreamReadWithToken: StoryObj<typeof StreamExample> = {
    play: async () => {
        const keys = [api.CF_ACCESS_ID_KEY, api.CF_ACCESS_SECRET_KEY, api.CF_ACCESS_ORIGIN_KEY];
        const saved = keys.map(key => localStorage.getItem(key));
        const originalFetch = window._originalFetch;
        const seen: {url: string; headers: Record<string, string>}[] = [];
        const chunks = [
            'event: progress\ndata: {"percent":40}\n\n: commentaire\n\nevent: err',
            'or\ndata: {"message":"Banque indisponible"}\n\n',
        ];
        try {
            api.setCfAccessCredentials('cf-id.access', 'cf-secret-token', 'https://sesterix.example.test');
            window._originalFetch = (async (url: string, init: RequestInit) => {
                seen.push({url, headers: init.headers as Record<string, string>});
                const encoder = new TextEncoder();
                return new Response(new ReadableStream({
                    start(controller) {
                        chunks.forEach(chunk => controller.enqueue(encoder.encode(chunk)));
                        controller.close();
                    },
                }), {status: 200, headers: {'Content-Type': 'text/event-stream'}});
            }) as typeof fetch;
            const events: string[] = [];
            const es = openEventStream('https://sesterix.example.test/api/bank-sync/connections/1/sync-stream');
            es.addEventListener('progress', e => events.push('progress ' + (e as MessageEvent).data));
            es.addEventListener('error', e => {
                events.push(e instanceof MessageEvent ? 'error ' + e.data : 'error réseau');
                es.close();
            });
            await waitFor(() => expect(events).toEqual([
                'progress {"percent":40}',
                'error {"message":"Banque indisponible"}',
            ]));
            await expect(seen).toHaveLength(1);
            await expect(seen[0].headers['CF-Access-Client-Id']).toBe('cf-id.access');
            await expect(seen[0].headers['CF-Access-Client-Secret']).toBe('cf-secret-token');
            await expect(es.readyState).toBe(2);
        } finally {
            window._originalFetch = originalFetch;
            keys.forEach((key, i) => saved[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, saved[i]!));
        }
    },
};

/** Sans jeton pour ce serveur, c'est un EventSource ordinaire. */
export const PlainEventSourceWithoutToken: StoryObj<typeof StreamExample> = {
    play: async () => {
        const es = openEventStream('http://sesterix.invalid:8434/api/bank-sync/connections/1/sync-stream');
        try {
            await expect(es).toBeInstanceOf(EventSource);
        } finally {
            es.close();
        }
    },
};
