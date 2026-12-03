import {api} from '../common/api';

interface Release {version:string; notes:string; date?:string}
export interface Changelog {version?:string; history?:Release[]; notes?:string}

export const changelogRequest = 'omnibank:changelog';

export function requestChangelog(version: string | undefined | null) {
    document.dispatchEvent(new CustomEvent(changelogRequest, {detail: {version}}));
}

export function loadChangelog(version: string | undefined, lang: string) {
    const query = new URLSearchParams({lang});
    if (version) query.set('version', version);
    return api.get<Changelog>(`/api/changelog?${query}`);
}

export function releaseNoteHtml(notes: string) {
    return DOMPurify.sanitize(marked.parse(notes));
}
