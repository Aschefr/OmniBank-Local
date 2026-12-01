export function iconMarkup(name: string, size = 16, cls = '') {
    return `<svg class="ico${cls ? ' ' + cls : ''}" width="${size}" height="${size}" aria-hidden="true"><use href="#ni-${name}"/></svg>`;
}
