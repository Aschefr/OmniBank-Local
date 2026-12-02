/** Calendar rules shared by the editor's live preview for all supported frequencies. */
export function seriesPreview(frequency:string, day:number, month:number | null, limit:number, today = new Date()) {
    const year = today.getFullYear(), currentMonth = today.getMonth();
    const indices = Array.from({length:limit}, (_, index) => index);
    if (frequency === 'Weekly' || frequency === 'Bi-Weekly') {
        const step = frequency === 'Weekly' ? 7 : 14;
        return indices.map(i => new Date(year, currentMonth, today.getDate() + (i + 1) * step));
    }
    if (frequency === 'Yearly') {
        const target = (month ?? 1) - 1;
        const start = year + Number(currentMonth > target || (currentMonth === target && today.getDate() > day));
        return indices.map(i => new Date(start + i, target, day));
    }
    if (frequency === 'Semi-Annually') {
        const first = (month ?? currentMonth + 1) - 1;
        const second = (first + 6) % 12;
        const start = new Date(year, currentMonth, today.getDate());
        return Array.from({length:5}, (_, i) => [new Date(year+i-1,first,day),new Date(year+i-1,second,day)])
            .flat().filter(date => date >= start).sort((a,b) => a.getTime()-b.getTime()).slice(0,limit);
    }
    const step = frequency === 'Quarterly' ? 3 : frequency === 'Bi-Monthly' ? 2 : 1;
    const start = currentMonth + Number(today.getDate() > day);
    return indices.map(i => new Date(year, start + i * step, day));
}
