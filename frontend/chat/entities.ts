import {controllerMethods} from '../controllerMethods';
interface Budget {id:number;name:string;envelope_type?:string; period?:string;expenses?:number;budget_amount?:number;percent?:number;balance?:number}
interface Account {id:number;name:string;type?:string;initial_balance?:number}
type Category = string | {id:number; name:string};
interface ChatTransaction {
    id:number;description:string;amount:number;date_operation?:string;date?:string;category?:string;is_income?:boolean;
    reconciliation_date?:string;from_account_name?:string;to_account_name?:string;
}
interface Recurrence extends ChatTransaction {frequency?:string;day_of_month?:number}
export interface Snapshot {
    id?:number; envelope_type?:string;period?:string; snapshot_year?:number;snapshot_month?:number;snapshot_date?:string;
    spent?:number;limit?:number;percent?:number;balance?:number;recent_txs?:ChatTransaction[];is_future?:boolean;
    balance_reconciled?:number;balance_projected?:number;account_type?:string;description?:string;amount?:number;
    frequency?:string;day_of_month?:number;category?:string;from_account?:string;to_account?:string;date_operation?:string;is_reconciled?:boolean;
}
interface Cache {budgets:Budget[];accounts:Account[];categories:Category[];recurrences:Recurrence[];transactions:ChatTransaction[]}
interface Badge {type:string;id:number;name:string;icon:string}
interface Host {messages?:unknown[];_activeAbortController?:AbortController|null;renderHistory():void}
function fmt(value:number) {return window.formatCurrency?.(value) ?? `${Number(value).toFixed(2)} €`;}
function snapshotDateBadge(date:string) {
    return `<span title="Données enregistrées lors de cette réponse" style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(255,255,255,0.08); color:var(--text-muted); font-weight:500; display:inline-flex; align-items:center; gap:3px; white-space:nowrap; flex-shrink:0;">
        <span>📸</span><span>${window.escapeHtml(date)}</span></span>`;
}
export const chatEntities = controllerMethods<Host>()({
    // ─── Smart Entity Badges & Interactive Popover Engine ───
    _entityCache: null as Cache | null,
    _entityLoadingPromise: null as Promise<Cache | undefined> | null,
    _popoverInitialized: false,

    async loadEntityCache(force = false) {
        if (this._entityCache && !force && this._entityCache.recurrences && this._entityCache.transactions) return this._entityCache;
        if (this._entityLoadingPromise && !force) return this._entityLoadingPromise;

        this._entityLoadingPromise = (async () => {
            try {
                const [bRes, aRes, cRes, rRes, tRes] = await Promise.all([
                    API.get<{budgets:Budget[]}>('/api/budgets/status').catch(() => null),
                    API.get<Account[]>('/api/accounts/').catch(() => null),
                    API.get<Category[]>('/api/categories/').catch(() => null),
                    API.get<Recurrence[]>('/api/recurrences/').catch(() => null),
                    API.get<ChatTransaction[]>('/api/transactions/?limit=100').catch(() => null)
                ]);
                this._entityCache = {
                    budgets: (bRes?.budgets || []).filter(b => b.name && b.name.trim().length >= 3),
                    accounts: (aRes || []).filter(a => a.name && a.name.trim().length >= 3),
                    categories: (cRes || []).filter(c => (typeof c === 'string' ? c : c.name).trim().length >= 3),
                    recurrences: (rRes || []).filter(r => r.description && r.description.trim().length >= 3),
                    transactions: (tRes || []).filter(t => t.description && t.description.trim().length >= 3)
                };
                // If messages are already displayed without full badges, trigger a re-render
                if (this.messages && this.messages.length > 0 && !this._activeAbortController) {
                    this.renderHistory();
                }
                return this._entityCache;
            } catch (e) {
                console.warn('[Chat] Échec du chargement des entités:', e);
            } finally {
                this._entityLoadingPromise = null;
            }
        })();
        return this._entityLoadingPromise;
    },

    enrichWithEntityBadges(html:string, entitySnapshots:Record<string,Snapshot> | null = null) {
        if (!html || typeof html !== 'string') return html;

        // Build list of entities sorted by length descending to match longest phrases first
        const entities:Badge[] = [];

        // 1. If message has historical snapshots attached, extract all snapshot entities directly!
        if (entitySnapshots && typeof entitySnapshots === 'object') {
            for (const [snapKey, snapData] of Object.entries(entitySnapshots)) {
                if (!snapData) continue;
                let type = 'category';
                let name = snapKey;
                let id = snapData.id || 0;
                if (snapKey.startsWith('budget:')) {
                    type = 'budget';
                    name = snapKey.substring(7);
                } else if (snapKey.startsWith('account:')) {
                    type = 'account';
                    name = snapKey.substring(8);
                } else if (snapKey.startsWith('category:')) {
                    type = 'category';
                    name = snapKey.substring(9);
                } else if (snapKey.startsWith('recurrence:')) {
                    type = 'recurrence';
                    name = snapKey.substring(11);
                } else if (snapKey.startsWith('transaction:')) {
                    type = 'transaction';
                    name = snapKey.substring(12);
                }
                if (name && name.length >= 3 && !entities.some(e => e.name.toLowerCase() === name.toLowerCase())) {
                    let icon = '🏷️';
                    if (type === 'budget') icon = snapData.envelope_type === 'savings' ? '🎯' : '🏷️';
                    else if (type === 'account') icon = '🏦';
                    else if (type === 'category') icon = '🛒';
                    else if (type === 'recurrence') icon = '🔄';
                    else if (type === 'transaction') icon = '💳';
                    entities.push({
                        type,
                        id,
                        name,
                        icon,
                    });
                }
            }
        }

        // 2. Supplement with global cache or live globals
        if (!this._entityCache || !this._entityCache.recurrences) {
            this.loadEntityCache();
        }
        let budgets = this._entityCache?.budgets;
        if (!budgets && window.BudgetsView?.statusData?.budgets) {
            budgets = window.BudgetsView.statusData.budgets;
        }
        let accounts = this._entityCache?.accounts;
        if (!accounts && window.accounts) {
            accounts = window.accounts;
        }
        let categories = this._entityCache?.categories;
        if (!categories && window.categories) {
            categories = window.categories;
        }
        let recurrences = this._entityCache?.recurrences;
        let transactions = this._entityCache?.transactions;

        if (!budgets && !accounts && !categories && !recurrences && !transactions && entities.length === 0) {
            return html;
        }

        const add = (type:string, id:number, name:string, icon:string, sameTypeOnly = false) => {
            if (!name || name.length < 3) return;
            const found = entities.some(e => (!sameTypeOnly || e.type === type) && e.name.toLowerCase() === name.toLowerCase());
            if (!found) entities.push({type,id,name,icon});
        };
        for (const b of budgets ?? []) add('budget', b.id, b.name, b.envelope_type === 'savings' ? '🎯' : '🏷️', true);
        for (const a of accounts ?? []) add('account', a.id, a.name, '🏦', true);
        for (const c of categories ?? []) add('category', typeof c === 'string' ? 0 : c.id, typeof c === 'string' ? c : c.name, '🛒');
        for (const r of recurrences ?? []) add('recurrence', r.id, r.description, '🔄');
        for (const tx of transactions ?? []) add('transaction', tx.id, tx.description, '💳');

        if (entities.length === 0) return html;
        entities.sort((a, b) => b.name.length - a.name.length);

        // Safe DOM parsing & text replacement
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
            const container = doc.body.firstElementChild;

            if (!container) return html;
            const walkTextNodes = (node:Node) => {
                if (!node) return;
                if (node instanceof Element) {
                    const tag = node.tagName.toLowerCase();
                    const isHeadingTag = tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6' || tag === 'th';
                    const isPseudoHeading = (tag === 'strong' || tag === 'b') && (
                        /^\s*(?:\d+[\.\)]|[A-ZÀ-ÿ\s]{4,}|[^\n\r]{15,}:?\s*$)/.test(node.textContent || '') ||
                        (node.textContent && node.textContent.trim().length > 25)
                    );

                    if (tag === 'pre' || tag === 'code' || tag === 'a' || tag === 'button' || tag === 'summary' ||
                        isHeadingTag || isPseudoHeading ||
                        node.classList.contains('ai-entity-badge') ||
                        node.classList.contains('ai-action-box') ||
                        node.classList.contains('ai-status-indicator') ||
                        node.classList.contains('tool-badge') ||
                        node.classList.contains('ai-think-details') ||
                        node.classList.contains('ai-think-summary')) {
                        return;
                    }
                    Array.from(node.childNodes).forEach(walkTextNodes);
                } else if (node.nodeType === Node.TEXT_NODE) {
                    const text = node.textContent;
                    if (!text || !text.trim()) return;

                    for (const ent of entities) {
                        const escapedName = ent.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                        const regex = new RegExp(`(?<![\\wÀ-ÿ])(${escapedName})(?![\\wÀ-ÿ])`, 'i');
                        const match = text.match(regex);
                        if (match) {
                            const matchIndex = match.index ?? 0;
                            const matchStr = match[0];

                            const beforeText = text.substring(0, matchIndex);
                            const afterText = text.substring(matchIndex + matchStr.length);

                            const badgeSpan = doc.createElement('span');
                            badgeSpan.className = `ai-entity-badge type-${ent.type}`;
                            badgeSpan.setAttribute('data-entity-type', ent.type);
                            badgeSpan.setAttribute('data-entity-id', String(ent.id));
                            badgeSpan.setAttribute('data-entity-name', ent.name);
                            badgeSpan.setAttribute('tabindex', '0');
                            badgeSpan.setAttribute('role', 'button');

                            // Attach historical snapshot data if available for this entity
                            if (entitySnapshots) {
                                const key = `${ent.type}:${ent.name}`;
                                const snap = entitySnapshots[key] ||
                                    Object.entries(entitySnapshots).find(([k]) => k.toLowerCase() === key.toLowerCase())?.[1];
                                if (snap) {
                                    badgeSpan.setAttribute('data-entity-snapshot', JSON.stringify(snap));
                                }
                            }

                            const icon = doc.createElement('span');
                            icon.className = 'ai-entity-icon';
                            icon.textContent = ent.icon;
                            const label = doc.createElement('span');
                            label.className = 'ai-entity-label';
                            label.textContent = matchStr;
                            badgeSpan.append(icon, label);

                            const parent = node.parentNode;
                            if (!parent) return;
                            if (beforeText) {
                                const preceding = doc.createTextNode(beforeText);
                                parent.insertBefore(preceding, node);
                                walkTextNodes(preceding);
                            }
                            parent.insertBefore(badgeSpan, node);
                            if (afterText) {
                                const remainingNode = doc.createTextNode(afterText);
                                parent.insertBefore(remainingNode, node);
                                walkTextNodes(remainingNode);
                            }
                            parent.removeChild(node);
                            return;
                        }
                    }
                }
            };

            walkTextNodes(container);
            return container.innerHTML;
        } catch (e) {
            console.warn('[Chat] Erreur de rendu des badges:', e);
            return html;
        }
    },

    initEntityPopover() {
        let popover = document.getElementById('aiEntityPopover');
        if (!popover) {
            popover = document.createElement('div');
            popover.id = 'aiEntityPopover';
            document.body.appendChild(popover);
        }

        if (this._popoverInitialized) return;
        this._popoverInitialized = true;

        let _hideTimeout: number | undefined;

        const showPopoverForBadge = async (badge: Element) => {
            clearTimeout(_hideTimeout);

            const entType = badge.getAttribute('data-entity-type');
            const entId = Number(badge.getAttribute('data-entity-id') || 0);
            const entName = badge.getAttribute('data-entity-name') ?? '';
            const snapshotRaw = badge.getAttribute('data-entity-snapshot');
            let snapshot = null;
            if (snapshotRaw) {
                try { snapshot = JSON.parse(snapshotRaw); } catch(e) {}
            }

            popover.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; border-bottom:1px solid var(--border-color); padding-bottom:8px;">
                    <div style="display:flex; align-items:center; gap:6px; font-weight:700; font-size:13px; color:var(--text-main); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                        <span>${entType === 'budget' ? '🏷️' : entType === 'account' ? '🏦' : entType === 'recurrence' ? '🔄' : entType === 'transaction' ? '💳' : '🛒'}</span>
                        <span title="${window.escapeHtml(entName)}">${window.escapeHtml(entName)}</span>
                    </div>
                    <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(99,102,241,0.15); color:var(--accent); text-transform:uppercase; font-weight:600;">
                        ${entType}
                    </span>
                </div>
                <div style="text-align:center; padding:15px 0; font-size:12px; color:var(--text-muted);">
                    <span class="spinner-border-sm" style="display:inline-block; width:14px; height:14px; border:2px solid; border-right-color:transparent; border-radius:50%; animation:spin 0.7s linear infinite;"></span>
                    <span style="margin-left:6px;">${window.i18n.t('budget_loading') || 'Chargement...'}</span>
                </div>
            `;

            popover.style.display = 'block';
            popover.classList.add('visible');

            const adjustPosition = () => {
                if (window.innerWidth <= 600) {
                    popover.style.top = '';
                    popover.style.left = '';
                    return;
                }
                const rect = badge.getBoundingClientRect();
                const popWidth = 320;
                let left = rect.left + (rect.width / 2) - (popWidth / 2);
                left = Math.max(12, Math.min(window.innerWidth - popWidth - 12, left));

                const popHeight = popover.offsetHeight || 280;
                let top = rect.bottom + 8;
                // If displaying below overflows the bottom of the screen:
                if (top + popHeight > window.innerHeight - 10) {
                    // Display ABOVE the badge if space allows
                    if (rect.top - popHeight - 8 > 10) {
                        top = rect.top - popHeight - 8;
                    } else {
                        // Clamp inside viewport
                        top = Math.max(10, window.innerHeight - popHeight - 12);
                    }
                }
                popover.style.top = `${top}px`;
                popover.style.left = `${left}px`;
            };

            adjustPosition();

            if (entType === 'budget') {
                await this._renderBudgetPopoverContent(popover, entId, entName, snapshot);
            } else if (entType === 'account') {
                await this._renderAccountPopoverContent(popover, entId, entName, snapshot);
            } else if (entType === 'recurrence') {
                await this._renderRecurrencePopoverContent(popover, entId, entName, snapshot);
            } else if (entType === 'transaction') {
                await this._renderTransactionPopoverContent(popover, entId, entName, snapshot);
            } else {
                await this._renderCategoryPopoverContent(popover, entName, snapshot);
            }

            // Re-adjust position with final rendered height
            requestAnimationFrame(() => adjustPosition());
        };

        const scheduleHide = () => {
            _hideTimeout = window.setTimeout(() => {
                popover.classList.remove('visible');
                setTimeout(() => {
                    if (!popover.classList.contains('visible')) {
                        popover.style.display = 'none';
                    }
                }, 180);
            }, 250);
        };

        // Event delegation
        document.addEventListener('mouseover', (e) => {
            if (!(e.target instanceof Element)) return;
            const badge = e.target.closest('.ai-entity-badge');
            if (badge && !badge.closest('h1, h2, h3, h4, h5, h6, th')) {
                showPopoverForBadge(badge);
            }
        });

        document.addEventListener('mouseout', (e) => {
            if (!(e.target instanceof Element)) return;
            const badge = e.target.closest('.ai-entity-badge');
            if (badge) {
                scheduleHide();
            }
        });

        popover.addEventListener('mouseenter', () => {
            clearTimeout(_hideTimeout);
        });

        popover.addEventListener('mouseleave', () => {
            scheduleHide();
        });

        document.addEventListener('click', (e) => {
            if (!(e.target instanceof Element)) return;
            const badge = e.target.closest('.ai-entity-badge');
            if (badge && !badge.closest('h1, h2, h3, h4, h5, h6, th')) {
                e.preventDefault();
                e.stopPropagation();
                showPopoverForBadge(badge);
            } else if (!e.target.closest('#aiEntityPopover')) {
                popover.classList.remove('visible');
                popover.style.display = 'none';
            }
        });

        if (!window._chatVariantListenerInitialized) {
            window._chatVariantListenerInitialized = true;
            window.addEventListener('chat:variant_ready', (e) => {
                const data = (e as CustomEvent<{session_id:number}>).detail;
                if (data && window.ChatView && window.ChatView.activeSessionId === data.session_id) {
                    if (typeof window.ChatView.loadMessages === 'function') {
                        window.ChatView.loadMessages();
                    }
                }
            });
        }
    },

    async _renderBudgetPopoverContent(popover:HTMLElement, budgetId:number, budgetName:string, snapshot: Snapshot | null = null) {
        const now = new Date();
        const y = snapshot?.snapshot_year || now.getFullYear();
        const m = snapshot?.snapshot_month || (now.getMonth() + 1);

        try {
            let budget:Budget | undefined;
            let spent = 0.0, limit = 0.0, pct = 0.0, remaining = 0.0, recent3: ChatTransaction[] = [];
            let isHistorical = false;

            if (snapshot) {
                isHistorical = true;
                spent = snapshot.spent || 0.0;
                limit = snapshot.limit || 0.0;
                pct = snapshot.percent !== undefined ? snapshot.percent : (limit > 0 ? (spent / limit * 100) : 0);
                remaining = snapshot.balance !== undefined ? snapshot.balance : (limit - spent);
                recent3 = snapshot.recent_txs || [];
            } else {
                // Live fallback (Option A)
                budget = (this._entityCache?.budgets || []).find(b => b.id === budgetId || b.name === budgetName);
                if (!budget) {
                    const statusRes = await API.get<{budgets:Budget[]}>('/api/budgets/status');
                    budget = (statusRes?.budgets || []).find(b => b.id === budgetId || b.name === budgetName);
                }

                spent = budget?.expenses || 0.0;
                limit = budget?.budget_amount || 0.0;
                pct = budget?.percent || (limit > 0 ? (spent / limit * 100) : 0);
                remaining = budget?.balance !== undefined ? budget.balance : (limit - spent);

                const isYearly = budget?.period === 'yearly';
                try {
                    const txUrl = isYearly
                        ? `/api/budgets/${budgetId || budget?.id}/transactions?year=${y}`
                        : `/api/budgets/${budgetId || budget?.id}/transactions?year=${y}&month=${m}`;
                    const txs = await API.get<ChatTransaction[]>(txUrl);
                    if (txs && txs.length > 0) {
                        recent3 = txs.slice(0, 3);
                    }
                } catch (e) {}
            }

            const isYearly = (budget?.period === 'yearly') || (snapshot?.period === 'yearly');
            const isFuture = snapshot?.is_future || (y > now.getFullYear() || (y === now.getFullYear() && m > (now.getMonth() + 1)));

            let barColor = '#10b981';
            if (pct >= 100) barColor = '#ef4444';
            else if (pct >= 80) barColor = '#f59e0b';

            let txHtml = '';
            if (recent3.length > 0) {
                txHtml = `
                    <div style="margin-top:10px; border-top:1px solid var(--border-color); padding-top:8px;">
                        <div style="font-size:11px; font-weight:600; color:var(--text-muted); margin-bottom:6px;">
                            ${window.i18n.t('chat_entity_recent_txs') || 'Dernières opérations'} :
                        </div>
                        <div style="display:flex; flex-direction:column; gap:4px;">
                            ${recent3.map(t => `
                                <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px;">
                                    <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:180px;" title="${window.escapeHtml(t.description)}">${window.escapeHtml(t.description)}</span>
                                    <span style="font-weight:600; color:${t.is_income ? '#10b981' : '#ef4444'};">${t.is_income ? '+' : '-'}${fmt(Math.abs(t.amount))}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            }

            const snapshotBadge = isHistorical ? `
                <span title="${isFuture ? 'Projection prévisionnelle pour cette période future' : 'Données enregistrées lors de cette réponse'}" style="font-size:10px; padding:2px 6px; border-radius:4px; background:${isFuture ? 'rgba(139,92,246,0.18)' : 'rgba(255,255,255,0.08)'}; color:${isFuture ? '#c084fc' : 'var(--text-muted)'}; font-weight:600; display:inline-flex; align-items:center; gap:3px; white-space:nowrap; flex-shrink:0; border:1px solid ${isFuture ? 'rgba(192,132,252,0.3)' : 'transparent'};">
                    <span>${isFuture ? '🔮' : '📸'}</span><span>${isYearly ? `${y} (Annuel)` : `${m}/${y}`}${isFuture ? ' (Prévu)' : ''}</span>
                </span>
            ` : (isYearly ? `<span style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(59,130,246,0.15); color:#60a5fa; font-weight:600;">Annuel</span>` : '');

            const snapshotContextJson = JSON.stringify({ snapshot_year: y, snapshot_month: isYearly ? null : m, is_yearly: isYearly }).replace(/"/g, '&quot;');
            const spentLabel = isFuture ? (window.i18n.t('chat_entity_committed_planned') || 'Engagé (Prévu)') : (isYearly ? 'Dépensé (Exercice)' : (window.i18n.t('chat_entity_spent') || 'Dépensé'));

            popover.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; gap:8px;">
                    <div style="display:flex; align-items:center; gap:6px; font-weight:700; font-size:13px; color:var(--text-main); min-width:0; flex:1; overflow:hidden;">
                        <span style="flex-shrink:0;">🏷️</span>
                        <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${window.escapeHtml(budgetName)}">${window.escapeHtml(budgetName)}</span>
                    </div>
                    <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                        ${snapshotBadge}
                        <span style="font-size:11px; font-weight:700; color:${barColor}; white-space:nowrap;">
                            ${pct.toFixed(1)}%
                        </span>
                        <button onclick="document.getElementById('aiEntityPopover').classList.remove('visible'); document.getElementById('aiEntityPopover').style.display='none';" style="background:transparent; border:none; color:var(--text-muted); cursor:pointer; font-size:15px; padding:0 4px; line-height:1; display:flex; align-items:center;" title="Fermer">✕</button>
                    </div>
                </div>

                <div style="background:rgba(128,128,128,0.2); border-radius:999px; height:8px; overflow:hidden; margin-bottom:8px;">
                    <div style="background:${barColor}; width:${Math.min(100, pct)}%; height:100%; border-radius:999px; transition:width 0.3s ease;"></div>
                </div>

                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:6px; font-size:11px; background:rgba(0,0,0,0.15); padding:8px; border-radius:8px; margin-bottom:8px;">
                    <div>
                        <span style="color:var(--text-muted);">${spentLabel} :</span>
                        <div style="font-weight:600; color:var(--text-main);">${fmt(spent)}</div>
                    </div>
                    <div>
                        <span style="color:var(--text-muted);">${window.i18n.t('chat_entity_limit') || 'Plafond'} :</span>
                        <div style="font-weight:600; color:var(--text-main);">${fmt(limit)}</div>
                    </div>
                </div>

                ${txHtml}

                <div style="display:flex; gap:8px; margin-top:12px;">
                    <button class="btn btn-primary" style="flex:1; padding:6px 8px; font-size:11px; border-radius:6px;" onclick="window.ChatView.navigateToBudget(${budgetId || snapshot?.id || 0}, ${window.jsArg(budgetName)}, ${y}, ${m})">
                        📊 ${window.i18n.t('chat_entity_open_budget') || 'Ouvrir dans Budgets'}
                    </button>
                    <button class="btn btn-secondary" style="flex:1; padding:6px 8px; font-size:11px; border-radius:6px;" onclick="window.ChatView.navigateToHistory(${window.jsArg(budgetName)}, ${snapshotContextJson})">
                        🔍 ${window.i18n.t('chat_entity_filter_ops') || 'Voir opérations'}
                    </button>
                </div>
            `;
        } catch (e) {
            popover.innerHTML = `<div style="font-size:12px; color:var(--text-muted); padding:10px;">🏷️ ${window.escapeHtml(budgetName)}</div>`;
        }
    },

    async _renderAccountPopoverContent(popover:HTMLElement, accountId:number, accountName:string, snapshot: Snapshot | null = null) {
        try {
            let balanceReconciled = 0, balanceProjected = 0, accountType = 'Compte', isHistorical = false;
            let snapshotDate = '';

            if (snapshot) {
                isHistorical = true;
                balanceReconciled = snapshot.balance_reconciled || 0;
                balanceProjected = snapshot.balance_projected || 0;
                accountType = snapshot.account_type || 'Compte';
                snapshotDate = snapshot.snapshot_date || '';
            } else {
                const accounts = this._entityCache?.accounts || (await API.get<Account[]>('/api/accounts/').catch(() => []));
                const acc = accounts.find(a => a.id === accountId || a.name === accountName);
                accountType = acc?.type || 'Compte';
                balanceReconciled = acc?.initial_balance || 0;
            }

            const snapshotBadge = isHistorical ? snapshotDateBadge(snapshotDate) : '';

            popover.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; gap:8px;">
                    <div style="display:flex; align-items:center; gap:6px; font-weight:700; font-size:13px; color:var(--text-main); min-width:0; flex:1; overflow:hidden;">
                        <span style="flex-shrink:0;">🏦</span>
                        <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${window.escapeHtml(accountName)}">${window.escapeHtml(accountName)}</span>
                    </div>
                    <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                        ${snapshotBadge}
                        <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(59,130,246,0.15); color:#3b82f6; text-transform:uppercase; font-weight:600; white-space:nowrap;">
                            ${accountType}
                        </span>
                        <button onclick="document.getElementById('aiEntityPopover').classList.remove('visible'); document.getElementById('aiEntityPopover').style.display='none';" style="background:transparent; border:none; color:var(--text-muted); cursor:pointer; font-size:15px; padding:0 4px; line-height:1; display:flex; align-items:center;" title="Fermer">✕</button>
                    </div>
                </div>

                <div style="background:rgba(0,0,0,0.15); padding:10px; border-radius:8px; margin-bottom:12px;">
                    <div style="display:flex; justify-content:space-between; font-size:11px; margin-bottom:4px;">
                        <span style="color:var(--text-muted);">${window.i18n.t('chat_entity_reconciled_bal') || 'Solde rapproché'} :</span>
                        <span style="font-weight:700; color:var(--text-main);">${fmt(balanceReconciled)}</span>
                    </div>
                    ${balanceProjected ? `
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Solde projeté :</span>
                        <span style="font-weight:700; color:var(--text-main);">${fmt(balanceProjected)}</span>
                    </div>` : ''}
                </div>

                <div style="display:flex; gap:8px;">
                    <button class="btn btn-primary" style="width:100%; padding:6px 8px; font-size:11px; border-radius:6px;" onclick="window.app.loadView('accounts'); document.getElementById('aiEntityPopover').style.display='none';">
                        🏦 ${window.i18n.t('chat_entity_open_account') || 'Ouvrir dans Comptes'}
                    </button>
                </div>
            `;
        } catch (e) {
            popover.innerHTML = `<div style="font-size:12px; color:var(--text-muted); padding:10px;">🏦 ${window.escapeHtml(accountName)}</div>`;
        }
    },

    async _renderCategoryPopoverContent(popover:HTMLElement, categoryName:string, snapshot: Snapshot | null = null) {
        try {
            let matchingTxs:ChatTransaction[] = [], isHistorical = false, snapshotDate = '';

            if (snapshot) {
                isHistorical = true;
                matchingTxs = snapshot.recent_txs || [];
                snapshotDate = snapshot.snapshot_date || '';
            } else {
                const txs = await API.get<ChatTransaction[]>(`/api/transactions/?search=${encodeURIComponent(categoryName)}&limit=15`);
                matchingTxs = (txs || []).filter(t =>
                    (t.category && t.category.toLowerCase() === categoryName.toLowerCase()) ||
                    (t.description && t.description.toLowerCase().includes(categoryName.toLowerCase()))
                );
            }

            let txListHtml = '';
            if (matchingTxs.length > 0) {
                const recent4 = matchingTxs.slice(0, 4);
                txListHtml = `
                    <div style="margin-top:10px; border-top:1px solid var(--border-color); padding-top:8px;">
                        <div style="font-size:11px; font-weight:600; color:var(--text-muted); margin-bottom:6px;">
                            ${window.i18n.t('chat_entity_recent_txs') || 'Dernières opérations'} :
                        </div>
                        <div style="display:flex; flex-direction:column; gap:5px;">
                            ${recent4.map(t => `
                                <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; padding:2px 0;">
                                    <div style="display:flex; flex-direction:column; max-width:180px; overflow:hidden;">
                                        <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:500;" title="${window.escapeHtml(t.description)}">${window.escapeHtml(t.description)}</span>
                                        <span style="font-size:9px; color:var(--text-muted);">${t.date_operation || t.date || ''}</span>
                                    </div>
                                    <span style="font-weight:600; color:${t.is_income ? '#10b981' : '#ef4444'}; white-space:nowrap;">
                                        ${t.is_income ? '+' : '-'}${fmt(Math.abs(t.amount))}
                                    </span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            } else {
                txListHtml = `
                    <div style="font-size:11px; color:var(--text-muted); margin:10px 0; font-style:italic;">
                        ${window.i18n.t('chat_entity_no_txs') || 'Aucune opération trouvée'}
                    </div>
                `;
            }

            const snapshotBadge = isHistorical ? snapshotDateBadge(snapshotDate) : '';

            const snapshotContextJson = isHistorical && snapshotDate ? JSON.stringify({ snapshot_date: snapshotDate }).replace(/"/g, '&quot;') : 'null';

            popover.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; gap:8px;">
                    <div style="display:flex; align-items:center; gap:6px; font-weight:700; font-size:13px; color:var(--text-main); min-width:0; flex:1; overflow:hidden;">
                        <span style="flex-shrink:0;">🛒</span>
                        <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${window.escapeHtml(categoryName)}">${window.escapeHtml(categoryName)}</span>
                    </div>
                    <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                        ${snapshotBadge}
                        <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(245,158,11,0.15); color:#f59e0b; font-weight:600; white-space:nowrap;">
                            Catégorie
                        </span>
                        <button onclick="document.getElementById('aiEntityPopover').classList.remove('visible'); document.getElementById('aiEntityPopover').style.display='none';" style="background:transparent; border:none; color:var(--text-muted); cursor:pointer; font-size:15px; padding:0 4px; line-height:1; display:flex; align-items:center;" title="Fermer">✕</button>
                    </div>
                </div>

                ${txListHtml}

                <div style="display:flex; gap:8px; margin-top:12px;">
                    <button class="btn btn-primary" style="width:100%; padding:6px 8px; font-size:11px; border-radius:6px;" onclick="window.ChatView.navigateToHistory(${window.jsArg(categoryName)}, ${snapshotContextJson})">
                        🔍 ${window.i18n.t('chat_entity_filter_ops') || 'Voir toutes les opérations'}
                    </button>
                </div>
            `;
        } catch (e) {
            popover.innerHTML = `
                <div style="font-weight:700; font-size:13px; margin-bottom:8px;">🛒 ${window.escapeHtml(categoryName)}</div>
                <button class="btn btn-primary" style="width:100%; font-size:11px;" onclick="window.ChatView.navigateToHistory(${window.jsArg(categoryName)})">
                    🔍 ${window.i18n.t('chat_entity_filter_ops') || 'Voir les opérations'}
                </button>
            `;
        }
    },

    async _renderRecurrencePopoverContent(popover:HTMLElement, recId:number, recName:string, snapshot: Snapshot | null = null) {
        try {
            let desc = recName, amount = 0, frequency = 'monthly', day = 1, category = '', fromAcc = '', toAcc = '', isHistorical = false;
            let snapshotDate = '';

            if (snapshot) {
                isHistorical = true;
                desc = snapshot.description || recName;
                amount = snapshot.amount || 0;
                frequency = snapshot.frequency || 'monthly';
                day = snapshot.day_of_month || 1;
                category = snapshot.category || '';
                fromAcc = snapshot.from_account || '';
                toAcc = snapshot.to_account || '';
                snapshotDate = snapshot.snapshot_date || '';
            } else {
                const recs = this._entityCache?.recurrences || (await API.get<Recurrence[]>('/api/recurrences/').catch(() => []));
                const rec = recs.find(r => r.id === recId || (r.description && r.description.toLowerCase() === recName.toLowerCase()));
                if (rec) {
                    desc = rec.description || recName;
                    amount = rec.amount || 0;
                    frequency = rec.frequency || 'monthly';
                    day = rec.day_of_month || 1;
                    category = rec.category || '';
                    fromAcc = rec.from_account_name || '';
                    toAcc = rec.to_account_name || '';
                }
            }

            const freqMap:Record<string,string> = {
                'monthly': 'Mensuel',
                'weekly': 'Hebdomadaire',
                'quarterly': 'Trimestriel',
                'yearly': 'Annuel'
            };
            const freqLabel = freqMap[(frequency || 'monthly').toLowerCase()] || frequency;

            const snapshotBadge = isHistorical ? snapshotDateBadge(snapshotDate) : '';

            let accountsStr = '';
            if (fromAcc && toAcc) {
                accountsStr = `${window.escapeHtml(fromAcc)} ➔ ${window.escapeHtml(toAcc)}`;
            } else if (fromAcc || toAcc) {
                accountsStr = window.escapeHtml(fromAcc || toAcc);
            }

            popover.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; gap:8px;">
                    <div style="display:flex; align-items:center; gap:6px; font-weight:700; font-size:13px; color:var(--text-main); min-width:0; flex:1; overflow:hidden;">
                        <span style="flex-shrink:0;">🔄</span>
                        <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${window.escapeHtml(desc)}">${window.escapeHtml(desc)}</span>
                    </div>
                    <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                        ${snapshotBadge}
                        <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(168,85,247,0.15); color:#a855f7; text-transform:uppercase; font-weight:600; white-space:nowrap;">
                            Récurrence
                        </span>
                        <button onclick="document.getElementById('aiEntityPopover').classList.remove('visible'); document.getElementById('aiEntityPopover').style.display='none';" style="background:transparent; border:none; color:var(--text-muted); cursor:pointer; font-size:15px; padding:0 4px; line-height:1; display:flex; align-items:center;" title="Fermer">✕</button>
                    </div>
                </div>

                <div style="background:rgba(0,0,0,0.15); padding:10px; border-radius:8px; margin-bottom:12px; display:flex; flex-direction:column; gap:6px;">
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Montant :</span>
                        <span style="font-weight:700; color:var(--text-main);">${fmt(amount)} / ${freqLabel.toLowerCase()}</span>
                    </div>
                    ${category ? `
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Catégorie :</span>
                        <span style="font-weight:600; color:var(--text-main);">${window.escapeHtml(category)}</span>
                    </div>` : ''}
                    ${accountsStr ? `
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Compte :</span>
                        <span style="font-weight:500; color:var(--text-main);">${accountsStr}</span>
                    </div>` : ''}
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Jour d'échéance :</span>
                        <span style="font-weight:500; color:var(--text-muted);">Le ${day} du mois</span>
                    </div>
                </div>

                <div style="display:flex; gap:8px;">
                    <button class="btn btn-primary" style="flex:1; padding:6px 8px; font-size:11px; border-radius:6px;" onclick="window.ChatView.navigateToRecurrences(${recId || snapshot?.id || 0}, ${window.jsArg(desc)})">
                        🔄 Gérer dans Récurrences
                    </button>
                    <button class="btn btn-secondary" style="flex:1; padding:6px 8px; font-size:11px; border-radius:6px;" onclick="window.ChatView.navigateToHistory(${window.jsArg(desc)})">
                        🔍 Voir opérations
                    </button>
                </div>
            `;
        } catch (e) {
            popover.innerHTML = `<div style="font-size:12px; color:var(--text-muted); padding:10px;">🔄 ${window.escapeHtml(recName)}</div>`;
        }
    },

    async _renderTransactionPopoverContent(popover:HTMLElement, txId:number, txDescription:string, snapshot: Snapshot | null = null) {
        try {
            let desc = txDescription, amount = 0, dateOp = '', category = '', fromAcc = '', toAcc = '', isReconciled = false, isHistorical = false;
            let snapshotDate = '';

            if (snapshot) {
                isHistorical = true;
                desc = snapshot.description || txDescription;
                amount = snapshot.amount || 0;
                dateOp = snapshot.date_operation || '';
                category = snapshot.category || '';
                fromAcc = snapshot.from_account || '';
                toAcc = snapshot.to_account || '';
                isReconciled = !!snapshot.is_reconciled;
                snapshotDate = snapshot.snapshot_date || '';
            } else {
                const txs = this._entityCache?.transactions || (await API.get<ChatTransaction[]>(`/api/transactions/?search=${encodeURIComponent(txDescription)}&limit=10`).catch(() => []));
                const tx = txs.find(t => t.id === txId || (t.description && t.description.toLowerCase() === txDescription.toLowerCase()));
                if (tx) {
                    desc = tx.description || txDescription;
                    amount = tx.amount || 0;
                    dateOp = tx.date_operation ? tx.date_operation.split('T')[0] : '';
                    category = tx.category || '';
                    fromAcc = tx.from_account_name || '';
                    toAcc = tx.to_account_name || '';
                    isReconciled = !!tx.reconciliation_date;
                }
            }

            const snapshotBadge = isHistorical ? snapshotDateBadge(snapshotDate) : '';

            let accountsStr = '';
            if (fromAcc && toAcc) {
                accountsStr = `${window.escapeHtml(fromAcc)} ➔ ${window.escapeHtml(toAcc)}`;
            } else if (fromAcc || toAcc) {
                accountsStr = window.escapeHtml(fromAcc || toAcc);
            }

            const isIncome = amount > 0;
            const amtColor = isIncome ? '#10b981' : '#ef4444';

            popover.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; gap:8px;">
                    <div style="display:flex; align-items:center; gap:6px; font-weight:700; font-size:13px; color:var(--text-main); min-width:0; flex:1; overflow:hidden;">
                        <span style="flex-shrink:0;">💳</span>
                        <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${window.escapeHtml(desc)}">${window.escapeHtml(desc)}</span>
                    </div>
                    <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                        ${snapshotBadge}
                        <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(6,182,212,0.15); color:#06b6d4; text-transform:uppercase; font-weight:600; white-space:nowrap;">
                            Opération
                        </span>
                        <button onclick="document.getElementById('aiEntityPopover').classList.remove('visible'); document.getElementById('aiEntityPopover').style.display='none';" style="background:transparent; border:none; color:var(--text-muted); cursor:pointer; font-size:15px; padding:0 4px; line-height:1; display:flex; align-items:center;" title="Fermer">✕</button>
                    </div>
                </div>

                <div style="background:rgba(0,0,0,0.15); padding:10px; border-radius:8px; margin-bottom:12px; display:flex; flex-direction:column; gap:6px;">
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Montant :</span>
                        <span style="font-weight:700; color:${amtColor};">${isIncome ? '+' : '-'}${fmt(Math.abs(amount))}</span>
                    </div>
                    ${dateOp ? `
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Date opération :</span>
                        <span style="font-weight:600; color:var(--text-main);">${dateOp}</span>
                    </div>` : ''}
                    ${category ? `
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Catégorie :</span>
                        <span style="font-weight:600; color:var(--text-main);">${window.escapeHtml(category)}</span>
                    </div>` : ''}
                    ${accountsStr ? `
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">Compte :</span>
                        <span style="font-weight:500; color:var(--text-main);">${accountsStr}</span>
                    </div>` : ''}
                    <div style="display:flex; justify-content:space-between; font-size:11px;">
                        <span style="color:var(--text-muted);">État :</span>
                        <span style="font-weight:500; color:${isReconciled ? '#10b981' : '#f59e0b'};">${isReconciled ? '✓ Rapprochée' : '⏳ Non pointée'}</span>
                    </div>
                </div>

                <div style="display:flex; gap:8px;">
                    <button class="btn btn-primary" style="flex:1; padding:6px 8px; font-size:11px; border-radius:6px;" onclick="window.ChatView.navigateToTransaction(${txId || snapshot?.id || 0}, ${window.jsArg(desc)}, '${dateOp}')">
                        🔍 Voir dans l'historique
                    </button>
                </div>
            `;
        } catch (e) {
            popover.innerHTML = `<div style="font-size:12px; color:var(--text-muted); padding:10px;">💳 ${window.escapeHtml(txDescription)}</div>`;
        }
    },

});
