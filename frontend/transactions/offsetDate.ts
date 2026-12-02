export function offsetDate(value:string, offset:number) {
    const date = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime())) return null;
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
}
