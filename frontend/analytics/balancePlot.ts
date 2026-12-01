export interface Point {date: string; balance: number | null}
export interface BalanceSeries {points: Point[]; color: string; label: string; k: number; cls: string}
export type Range = {start: string | null; end: string} & ({kind: 'year'; year: number} | {kind: 'custom' | 'all' | 'rolling'});
export interface Rhythm {income: number; fixed: number; variable: number; nbDays?: number}
export interface AnalyticsAccount {id: number; is_loan?: boolean}

export function sampledBalance(list: BalanceSeries[], limit: number) {
    const n = list[0].points.length;
    const stride = Math.max(1, Math.ceil(n / limit));
    const idx: number[] = [];
    for (let i = 0; i < n; i += stride) idx.push(i);
    if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
    const values = list.flatMap(series => idx.map(i => series.points[i]?.balance).filter(v => v != null));
    let lo = Math.min(...values), hi = Math.max(...values);
    if (lo === hi) { lo -= 1; hi += 1; }
    return {idx, lo, hi};
}
