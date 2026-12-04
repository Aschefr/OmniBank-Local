export type PromptKind = 'personality' | 'guide';
export interface PromptPreview {
    prompt_tokens: number;
    tools_tokens: number;
    num_ctx: number;
    layers: {id: string; tokens: number; text: string}[];
}

export const aiPromptSettings = {
    key(kind: PromptKind, lang: string) {
        return kind === 'guide' ? 'ai_app_guide_' + lang : 'ai_chat_personality';
    },
    async defaults(lang: string) {
        const data = await API.get<Record<string, string>>('/api/chat/prompt/personality-default?lang=' + lang);
        return {personality: data.default || '', guide: data.guide || ''};
    },
    save(kind: PromptKind, lang: string, text: string) {
        return API.post('/api/config/', {[this.key(kind, lang)]: text});
    },
    preview(role: string, lang: string) {
        return API.get<PromptPreview>('/api/chat/prompt/preview?role=' + encodeURIComponent(role) + '&lang=' + lang);
    },
};
