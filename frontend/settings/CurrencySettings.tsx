import {useState} from 'react';
import {permissiveMatch} from '../common/format';
import {RateRows} from './ExchangeRateRows';
import {exchangeRates, type ExchangeRate} from './exchangeRates';

interface Props {
    base: string;
    ready: boolean;
    rates: ExchangeRate[];
    failed: boolean;
    t(key: string): string;
    service: Pick<typeof exchangeRates,'addExchangeRate' | 'deleteExchangeRate' | 'saveBaseCurrency' | 'fetchOnlineRates'>;
}

export function CurrencySettings({base,ready,rates,failed,t,service}: Props) {
    const [from,setFrom] = useState('');
    const [to,setTo] = useState('');
    const [amount,setAmount] = useState('');
    const [query,setQuery] = useState('');
    const [pending,setPending] = useState<'write' | 'refresh' | null>(null);
    const busy = pending !== null;
    const filtered = rates.filter(rate => permissiveMatch([rate.from_currency,rate.to_currency,rate.from_currency+'/'+rate.to_currency], query));
    async function submit(action: () => Promise<unknown>, kind: 'write' | 'refresh' = 'write') {
        setPending(kind);
        try { await action(); }
        finally { setPending(null); }
    }
    async function add() {
        await submit(async () => {
            if (await service.addExchangeRate(from,to,amount)) {
                setFrom(''); setTo(''); setAmount('');
            }
        });
    }
    return <div className="config-card" id="configCurrenciesCard">
    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6" /><path d="M18.09 10.37A6 6 0 1 1 10.34 18" /><path d="M7 6h1v4" /></svg></span> <span data-i18n="config_currency_title">{t('config_currency_title')}</span></h3>
    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_currency_desc">{t('config_currency_desc')}</p>
    <div style={{marginBottom: '18px', maxWidth: '320px'}}>
        <label htmlFor="conf_base_currency" style={{display: 'block', fontSize: '11.5px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: '6px'}} data-i18n="config_base_currency_label">{t('config_base_currency_label')}</label>
        <select id="conf_base_currency" className="inline-input" style={{border: '1px solid var(--border-color)', padding: '8px 12px', width: '100%', fontSize: '13.5px'}} value={base} disabled={!ready || busy} onChange={event => { const value = event.currentTarget.value; void submit(() => service.saveBaseCurrency(value)); }}>
            <option value="EUR">{t('config_currency_eur')}</option>
            <option value="USD">{t('config_currency_usd')}</option>
            <option value="GBP">{t('config_currency_gbp')}</option>
            <option value="CHF">{t('config_currency_chf')}</option>
            <option value="CAD">{t('config_currency_cad')}</option>
            <option value="JPY">{t('config_currency_jpy')}</option>
        </select>
    </div>
    <details className="config-collapse" id="configRatesDetails">
        <summary data-i18n="config_rates_summary">{t('config_rates_summary')}</summary>
    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', margin: '18px 0 10px 0'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
            <h4 style={{margin: '0', fontSize: '13.5px', fontWeight: '600'}} data-i18n="config_exchange_rates_title">{t('config_exchange_rates_title')}</h4>
            <span id="rateCountBadge" className="badge" style={{background: 'rgba(var(--accent-rgb), 0.1)', color: 'var(--primary)', fontSize: '11.5px', fontWeight: '600', padding: '2px 8px', borderRadius: '8px'}}>{t('config_rates_count').replace('{count}', String(rates.length))}</span>
        </div>
        <button className="btn btn-secondary btn-sm" id="btnFetchOnlineRates" disabled={busy} onClick={() => void submit(() => service.fetchOnlineRates(), 'refresh')} style={{fontSize: '12px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px'}} data-i18n={pending === 'refresh' ? 'config_rates_refreshing' : 'config_btn_fetch_online'}>{t(pending === 'refresh' ? 'config_rates_refreshing' : 'config_btn_fetch_online')}</button>
    </div>
    <form onSubmit={event => { event.preventDefault(); void add(); }} className="rate-add-container" style={{background: 'var(--bg-base)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '8px'}}>
        <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
            <input type="text" id="rate_from" aria-label={t('config_rate_from_placeholder')} disabled={busy} value={from} onChange={event => setFrom(event.currentTarget.value)} className="inline-input" placeholder={t('config_rate_from_placeholder')} style={{flex: '1', minWidth: '80px', textTransform: 'uppercase', fontSize: '13px', textAlign: 'center', fontWeight: '600'}} />
            <span style={{fontWeight: '700', color: 'var(--text-muted)', fontSize: '13px'}}>➔</span>
            <input type="text" id="rate_to" aria-label={t('config_rate_to_placeholder')} disabled={busy} value={to} onChange={event => setTo(event.currentTarget.value)} className="inline-input" placeholder={t('config_rate_to_placeholder')} style={{flex: '1', minWidth: '80px', textTransform: 'uppercase', fontSize: '13px', textAlign: 'center', fontWeight: '600'}} />
        </div>
        <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
            <input type="number" id="rate_value" aria-label={t('config_rate_val_placeholder')} disabled={busy} value={amount} onChange={event => setAmount(event.currentTarget.value)} className="inline-input" placeholder={t('config_rate_val_placeholder')} step="any" style={{flex: '1', minWidth: '100px', fontSize: '13px'}} />
            <button className="btn btn-primary btn-sm" type="submit" disabled={busy} style={{padding: '6px 14px', fontSize: '13px', whiteSpace: 'nowrap', fontWeight: '600'}} data-i18n="config_btn_add_rate">{t('config_btn_add_rate')}</button>
        </div>
    </form>
    <div style={{marginBottom: '8px'}}>
        <input type="text" id="rateSearchInput" className="inline-input" placeholder={t('config_rate_search_placeholder')} style={{width: '100%', fontSize: '13px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}} aria-label={t('config_rate_search_placeholder')} value={query} onChange={event => setQuery(event.currentTarget.value)} />
    </div>
    <div style={{maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--bg-surface)'}}>
        <table className="data-table rates-table" style={{width: '100%', margin: '0', fontSize: '13px', borderCollapse: 'collapse'}}>
            <thead style={{position: 'sticky', top: '0', background: 'var(--bg-surface)', zIndex: '2', borderBottom: '1px solid var(--border-color)'}}>
                <tr>
                    <th style={{padding: '8px 10px', textAlign: 'left', fontSize: '11.5px'}} data-i18n="config_th_pair">{t('config_th_pair')}</th>
                    <th style={{padding: '8px 10px', textAlign: 'left', fontSize: '11.5px'}} data-i18n="config_th_rate">{t('config_th_rate')}</th>
                    <th style={{width: '36px', textAlign: 'center', padding: '8px 4px'}}></th>
                </tr>
            </thead>
            <tbody id="exchangeRatesBody">
                    <RateRows rows={filtered} empty={t(failed ? 'config_rates_error' : rates.length ? 'config_rates_no_match' : 'config_rates_empty')}
                        remove={id => void submit(() => service.deleteExchangeRate(id))} removeLabel={t('btn_delete')} disabled={busy} failed={failed} />
            </tbody>
        </table>
    </div>
    </details>
</div>;
}
