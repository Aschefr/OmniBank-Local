interface DatedTransaction {date_operation?: string | null; reconciliation_date?: string | null; is_skipped?: boolean}
interface HistoryLabel {entity_type?: string; action_type?: string; name?: string; amount?: number | string}

function activeProfile() {
    return window.app?.profiles?.find(profile => profile.id === window.app.activeProfileId);
}

export function formatCurrency(amount: number | string | null | undefined, currencyCode?: string) {
    const profileCurr = activeProfile()?.currency;
    const code = (currencyCode || profileCurr || window.appBaseCurrency || 'EUR').toUpperCase();
    const num = (amount === null || amount === undefined || isNaN(Number(amount))) ? 0 : Number(amount);
    try {
        const lang = (window.i18n && window.i18n.currentLang === 'en') ? 'en-US' : 'fr-FR';
        let formatted = new Intl.NumberFormat(lang, { style: 'currency', currency: code }).format(num);
        if (code === 'USD') {
            formatted = formatted.replace(/\s*\$US|US\$\s*/g, ' $');
        }
        return formatted;
    } catch (e) {
        return `${num.toFixed(2)} ${code}`;
    }
}

export function isPastUnreconciled(tx?: DatedTransaction | null) {
    if (!tx || tx.reconciliation_date || tx.is_skipped) return false;
    if (!tx.date_operation) return false;
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const opDateStr = String(tx.date_operation).substring(0, 10);
    return opDateStr < todayStr;
}

/** À rapprocher dès maintenant : pas encore rapprochée et datée d'aujourd'hui ou avant (une échéance future attend sa date). */
export function isDueUnreconciled(tx?: DatedTransaction | null) {
    if (!tx || tx.reconciliation_date || tx.is_skipped || !tx.date_operation) return false;
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return String(tx.date_operation).substring(0, 10) <= todayStr;
}

export function renderDateWithStatus(tx?: DatedTransaction | null, overrideFormat?: string) {
    const formatted = formatDate(tx ? tx.date_operation : null, overrideFormat);
    if (tx && isPastUnreconciled(tx)) {
        return `<span class="date-past-unreconciled" title="Opération passée non rapprochée">${formatted}</span>`;
    }
    return formatted;
}

export function formatDate(dateString?: string | number | Date | null, overrideFormat?: string) {
    if (!dateString) return "";
    const profileFmt = activeProfile()?.date_format;
    const fmt = overrideFormat || profileFmt || window.appDateFormat || 'DD/MM/YYYY';

    let y, m, d;
    if (typeof dateString === 'string' && dateString.length >= 10) {
        const parts = dateString.substring(0, 10).split('-');
        if (parts.length === 3) {
            y = parts[0];
            m = parts[1];
            d = parts[2];
        }
    }
    if (!y || !m || !d) {
        const dateObj = new Date(dateString);
        if (isNaN(dateObj.getTime())) return String(dateString);
        y = String(dateObj.getFullYear());
        m = String(dateObj.getMonth() + 1).padStart(2, '0');
        d = String(dateObj.getDate()).padStart(2, '0');
    }

    if (fmt === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
    if (fmt === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
    return `${d}/${m}/${y}`;
}

export function formatHistoryLabel(data?: HistoryLabel) {
    if (!data || !data.entity_type || !data.action_type) return '';

    const actionText = window.i18n.t('history_action_' + data.action_type.toLowerCase());
    const entityPrepKey = 'history_entity_prep_' + data.entity_type;
    const entityPrepForm = window.i18n.t(entityPrepKey);
    const hasPrep = entityPrepForm && entityPrepForm !== entityPrepKey;
    const actionEntity = hasPrep
        ? actionText + ' ' + entityPrepForm
        : actionText + ' ' + (window.i18n.t('history_entity_' + data.entity_type) || data.entity_type);

    if (data.name && data.amount != null) {
        return window.i18n.tp('history_action_compose', {
            action: actionEntity,
            name: data.name,
            amount: String(data.amount).replace('.', ',')
        });
    }
    if (data.name) {
        return window.i18n.tp('history_action_compose_name', {
            action: actionEntity,
            name: data.name
        });
    }
    if (data.amount != null) {
        return actionEntity + ' (' + String(data.amount).replace('.', ',') + ' €)';
    }
    return actionEntity;
}

export function cleanStringForSearch(str: unknown) {
    if (str == null) return '';
    return str.toString()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

/**
 * Permissive search matcher:
 * - Accent-insensitive (e.g. "é" matches "e", "ç" matches "c", "ô" matches "o")
 * - Case-insensitive
 * - Multi-word / token permissive: all space-separated terms must be found in any order across the searchable text
 * - Amount normalization: matches numbers formatted with dot or comma (e.g. "45,50" matches "45.50")
 *
 * @param {string|string[]} haystack - Single string or array of strings to search in
 * @param {string} query - User search input
 * @returns {boolean} true if query matches haystack
 */
export function permissiveMatch(haystack: unknown, query: string) {
    if (!query) return true;
    const cleanQuery = cleanStringForSearch(query);
    if (!cleanQuery) return true;

    let target = '';
    if (Array.isArray(haystack)) {
        target = haystack.filter(h => h != null).map(h => cleanStringForSearch(h)).join(' ');
    } else {
        target = cleanStringForSearch(haystack);
    }
    if (!target) return false;

    const tokens = cleanQuery.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return true;

    return tokens.every(token => {
        if (target.includes(token)) return true;
        // Also check comma <-> dot variant for numbers (e.g. "45,50" <-> "45.50")
        if (token.includes(',')) {
            const dotToken = token.replace(/,/g, '.');
            if (target.includes(dotToken)) return true;
        } else if (token.includes('.')) {
            const commaToken = token.replace(/\./g, ',');
            if (target.includes(commaToken)) return true;
        }
        return false;
    });
}
