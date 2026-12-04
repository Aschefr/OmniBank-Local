export function measurePageBreaks(sheet: HTMLElement) {
    const PAGE_HEIGHT = 1047; // A4 à 96 ppp moins les marges d'impression de 10 mm
    const wrapper = sheet.querySelector<HTMLElement>('.export-page-content-wrapper');
    if (!wrapper) return [];
    const atoms:Element[] = [];
    const collect = (parent:Element) => {
        for (const child of parent.children) {
            const cs = getComputedStyle(child);
            if (cs.display === 'none') continue;
            const keepTogether = cs.breakInside === 'avoid' || cs.pageBreakInside === 'avoid' || child.tagName === 'TR' || child.tagName === 'svg';
            if (!keepTogether && child.children.length) collect(child);
            else atoms.push(child);
        }
    };
    collect(wrapper);

    // Les positions mesurées à l'écran sont réduites par le zoom de la feuille
    const scale = parseFloat(getComputedStyle(sheet).zoom) || 1;
    const origin = wrapper.getBoundingClientRect().top;
    const breaks:number[] = [];
    let pageTop = 0;
    let repeated = 0;
    atoms.forEach(atom => {
        const rect = atom.getBoundingClientRect();
        if (!rect.height) return;
        const top = (rect.top - origin) / scale;
        const bottom = (rect.bottom - origin) / scale;
        if (bottom - pageTop + repeated > PAGE_HEIGHT && top > pageTop) {
            // Le titre d'un tableau part avec sa première ligne
            const titleAbove = atom.closest('[data-type]')?.querySelector<HTMLElement>('.analytics-card-header');
            const titleTop = titleAbove && atom.closest('thead') ? (titleAbove.getBoundingClientRect().top - origin) / scale : null;
            const cut = titleTop !== null && titleTop > pageTop ? titleTop : top;
            breaks.push(cut);
            pageTop = cut;
            const head = atom.closest('tbody') ? atom.closest('table')?.tHead : null;
            repeated = head ? head.getBoundingClientRect().height / scale : 0;
        }
    });
    return breaks;
}
