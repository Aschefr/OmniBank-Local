export function translateUi(key:string, fallback=key) {
    return window.i18n?.t(key, fallback) ?? fallback;
}
