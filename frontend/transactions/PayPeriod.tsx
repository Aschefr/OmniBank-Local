export type PeriodDirection = 'prev' | 'next' | 'current';
type PeriodKind = 'active' | 'skipped' | 'history';
export interface Payment { date: string; amount: number; validated_pay_date?: string; logical_period?: string }
interface PeriodSource {
    history: boolean;
    skipped: boolean;
    bounds: { start: string; end: string; pay?: Payment | null } | null;
    historicalPay?: Payment;
    nextDate: string;
    nextAmount: number;
    validatedDate?: string;
    logicalPeriod?: string;
    previous: boolean;
    next: boolean;
}
export interface PayPeriodData {
    kind: PeriodKind;
    date: string;
    amount: number;
    start: string;
    end: string;
    oldest?: string;
    previous: boolean;
    next: boolean;
}

export function fallbackStart(validated?: string, logicalPeriod?: string) {
    if (validated) {
        const date = new Date(validated);
        date.setDate(date.getDate() + 1);
        return date.toISOString().slice(0, 10);
    }
    if (!logicalPeriod) return '';
    const [year, month] = logicalPeriod.split('-').map(Number);
    return new Date(year, month - 1, 1).toISOString().slice(0, 10);
}

export function payPeriodData(source: PeriodSource): PayPeriodData {
    const { bounds, historicalPay, history } = source;
    const date = history ? bounds?.start ?? historicalPay?.date ?? '' : source.nextDate;
    const amount = history ? (bounds ? bounds.pay?.amount : historicalPay?.amount) ?? 0 : source.nextAmount;
    return {
        date, amount, previous: source.previous, next: source.next,
        kind: history ? 'history' : source.skipped ? 'skipped' : 'active',
        start: bounds?.start ?? fallbackStart(history ? historicalPay?.validated_pay_date : source.validatedDate,
            history ? historicalPay?.logical_period : source.logicalPeriod),
        end: bounds?.end ?? date,
    };
}

interface Props {
    data: PayPeriodData;
    t(key: string): string;
    money(amount: number): string;
    formatDate(value: string): string;
    navigate(direction: PeriodDirection): void;
    skip(): void;
}
export function PayPeriod({ data, t, money, formatDate, navigate, skip }: Props) {
    const { kind } = data;
    const format = (s: string) => s ? formatDate(s) : '';
    const description = t('paycheck_widget_' + kind + '_desc').replaceAll('{date}', format(data.date))
        .replaceAll('{amount}', money(data.amount)).replaceAll('{period_start}', format(data.start)).replaceAll('{period_end}', format(data.end));
    const action = <button className={'btn ' + (kind === 'skipped' ? 'btn-secondary' : 'btn-primary')}
            disabled={kind === 'history'} title={kind === 'history' ? t('tooltip_historical_disabled') : undefined} onClick={skip}>
            <span>{kind === 'skipped' ? '⏪' : '⏩'}</span>{t('paycheck_widget_btn_' + (kind === 'skipped' ? 'cancel' : 'force'))}</button>;
    return <div className={'paycheck-widget-inner pay-period-' + kind}><div className="paycheck-widget-top">
        <div className="paycheck-widget-info"><div className="paycheck-widget-icon">📅</div><div className="paycheck-widget-text">
            <span className="paycheck-widget-title">{t('paycheck_widget_status_' + kind)}</span>
            <span id="paycheckWidgetDesc" className="paycheck-widget-desc">{description}{data.oldest && kind !== 'history' &&
                t('paycheck_widget_unreconciled_suffix').replaceAll('{date}', format(data.oldest))}</span></div></div>
        <div className="paycheck-widget-nav"><div className="paycheck-nav-arrows">
            <button className="btn btn-sm" title={t('tooltip_prev_period')} disabled={!data.previous} onClick={() => navigate('prev')}>◀</button>
            <button className="btn btn-sm" title={t('btn_current_period')} onClick={() => navigate('current')}>📅</button>
            <button className="btn btn-sm" title={t('tooltip_next_period')} disabled={!data.next} onClick={() => navigate('next')}>▶</button>
        </div></div></div>
        <div className="paycheck-widget-actions">{kind === 'skipped' ? action : <div style={{display:'flex',gap:8,alignItems:'center'}}>{action}</div>}</div>
    </div>;
}
