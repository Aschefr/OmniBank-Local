// Taille du texte choisie dans le système (Android : Affichage > Taille de la police, jusqu'à 200 %).
// La WebView agrandit le texte mais pas les boîtes : les jauges et les grilles à deux colonnes s'adaptent
// grâce à --text-scale et à l'attribut data-large-text posés sur <html>.
export const LARGE_TEXT_SCALE = 1.3;

export function measureTextScale(root: HTMLElement = document.documentElement): number {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;font-size:100px;line-height:1';
    root.appendChild(probe);
    const scale = parseFloat(getComputedStyle(probe).fontSize) / 100;
    probe.remove();
    return Number.isFinite(scale) && scale > 0 ? Math.round(scale * 100) / 100 : 1;
}

export function applyTextScale(root: HTMLElement = document.documentElement): number {
    const scale = measureTextScale(root);
    root.style.setProperty('--text-scale', String(scale));
    root.toggleAttribute('data-large-text', scale >= LARGE_TEXT_SCALE);
    return scale;
}
