/** A null selection represents every open account. */
export function toggleAccountSelection(selected:number[] | null, id:number | null, total:number) {
    if (id === null) return null;
    if (!selected) return [id];
    const next = selected.includes(id) ? selected.filter(item => item !== id) : [...selected,id];
    return next.length && next.length < total ? next : null;
}
