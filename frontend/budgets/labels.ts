export function t(key:string, fallback:string) {return window.i18n?.t(key) || fallback;}
export function tp(key:string, params:Record<string,string|number>, fallback:string) {
    let value = t(key, fallback);
    for (const [k,v] of Object.entries(params)) value = value.split(`{${k}}`).join(String(v));
    return value;
}
export function esc(value:unknown) {return window.escapeHtml(String(value ?? ''));}
