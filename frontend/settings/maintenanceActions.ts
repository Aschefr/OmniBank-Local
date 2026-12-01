import {errorMessage} from '../banking/vault';

interface MaintenanceTransaction {
    id: number;
    date_operation: string;
    description: string;
    category: string;
    amount: number;
}

interface TypePreview {
    count: number;
    affected_categories: {name: string; shared: boolean}[];
    sample: MaintenanceTransaction[];
}

interface CategoryPreview {
    count: number;
    total_tx_mismatches: number;
    categories: {
        name: string;
        current_type: string;
        suggested_type: string;
        reason: string;
        total_txs: number;
        templates_count: number;
        sample: {date: string; description: string; amount: number}[];
    }[];
}

interface RecurrenceGroup {
    template_description: string;
    transactions: MaintenanceTransaction[];
}

interface GroupPreview<T extends RecurrenceGroup> {
    count: number;
    groups: T[];
}

function transactionRows(transactions: MaintenanceTransaction[], kind: 'orphan' | 'convert') {
    const hover = kind === 'orphan' ? 'rgba(239,68,68,0.04)' : 'rgba(99,102,241,0.04)';
    return transactions.map(tx => `
                            <label style="display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--border-color);cursor:pointer;transition:background 0.15s;" onmouseover="this.style.background='${hover}'" onmouseout="this.style.background=''">
                                <input type="checkbox" class="${kind}-tx-cb" value="${tx.id}" checked style="width:16px;height:16px;flex-shrink:0;">
                                <span style="flex:1;font-size:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
                                    <span style="color:var(--text-muted);min-width:85px;">${tx.date_operation.split('T')[0]}</span>
                                    <span style="font-weight:500;flex:1;min-width:120px;">${window.escapeHtml(tx.description)}</span>
                                    <span style="color:var(--text-muted);font-size:12px;">${window.escapeHtml(tx.category || '')}</span>
                                    <span style="font-weight:700;min-width:80px;text-align:right;">${formatCurrency(tx.amount)}</span>
                                </span>
                            </label>`).join('');
}

function selectedIdsFor(kind: 'orphan' | 'convert') {
    return Array.from(document.querySelectorAll<HTMLInputElement>(`.${kind}-tx-cb:checked`), cb => Number(cb.value));
}

export const maintenanceActions = {
    async fixTypeMismatch() {
        const btn = document.querySelector<HTMLButtonElement>('#btnFixTypeMismatch');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Analyse...'; }
        try {
            const preview = await API.get<TypePreview>('/api/maintenance/fix_type_mismatch/preview');
            if (btn) { btn.disabled = false; btn.innerHTML = '🔧 ' + (window.i18n.t('maintenance_fix_types') || 'Fix inconsistent types'); }

            if (preview.count === 0) {
                showInlineMessage('✅', window.i18n.t('maintenance_no_fix_needed') || 'No inconsistencies detected. Everything is in order!');
                return;
            }

            // Build a clear, user-friendly preview
            const sharedCats = preview.affected_categories.filter(c => c.shared);
            const nonSharedCats = preview.affected_categories.filter(c => !c.shared);

            // Summary section
            let summaryHtml = `
                <div style="background:var(--bg-surface);border-radius:10px;padding:14px;margin-bottom:14px;border:1px solid var(--border-color);">
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                        <span style="font-size:20px;">🔍</span>
                        <strong style="font-size:14px;">${window.i18n.t('maintenance_summary') || "Résumé de l'analyse"}</strong>
                    </div>
                    <p style="margin:0;font-size:13px;color:var(--text-muted);line-height:1.5;">
                        <strong style="color:var(--text-main);">${preview.count}</strong>
                        ${window.i18n.t('maintenance_summary_desc') || "opération(s) récurrentes sont classées comme « Dépense variable » alors qu'elles devraient être en « Charge fixe ». Cette correction mettra à jour leur type automatiquement."}
                    </p>
                </div>`;

            // Sample transactions table
            let sampleHtml = '';
            if (preview.sample && preview.sample.length > 0) {
                const rows = preview.sample.slice(0, 5).map(tx => `
                    <tr>
                        <td style="padding:6px 8px;border-bottom:1px solid var(--border-color);font-size:12px;">${tx.date_operation || '-'}</td>
                        <td style="padding:6px 8px;border-bottom:1px solid var(--border-color);font-size:12px;">${window.escapeHtml(tx.description || '-')}</td>
                        <td style="padding:6px 8px;border-bottom:1px solid var(--border-color);font-size:12px;">${window.escapeHtml(tx.category || '-')}</td>
                        <td style="padding:6px 8px;border-bottom:1px solid var(--border-color);font-size:12px;text-align:right;">${formatCurrency(tx.amount)}</td>
                        <td style="padding:6px 8px;border-bottom:1px solid var(--border-color);font-size:12px;color:var(--color-expense);">variable → <span style="color:#10b981;">fixe</span></td>
                    </tr>
                `).join('');

                sampleHtml = `
                <div style="margin-bottom:14px;">
                    <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;font-weight:600;text-transform:uppercase;">
                        ${window.i18n.t('maintenance_sample') || "Exemples d'opérations concernées"}
                        ${preview.count > 5 ? '<span style="font-weight:400;text-transform:none;"> (5 sur ' + preview.count + ')</span>' : ''}
                    </div>
                    <div style="overflow-x:auto;border-radius:8px;border:1px solid var(--border-color);">
                        <table style="width:100%;border-collapse:collapse;">
                            <thead><tr style="background:var(--bg-surface);">
                                <th style="padding:6px 8px;text-align:left;font-size:12px;color:var(--text-muted);">${window.i18n.t('col_date_op') || 'Date'}</th>
                                <th style="padding:6px 8px;text-align:left;font-size:12px;color:var(--text-muted);">${window.i18n.t('col_description') || 'Description'}</th>
                                <th style="padding:6px 8px;text-align:left;font-size:12px;color:var(--text-muted);">${window.i18n.t('col_category') || 'Category'}</th>
                                <th style="padding:6px 8px;text-align:right;font-size:12px;color:var(--text-muted);">${window.i18n.t('col_amount') || 'Amount'}</th>
                                <th style="padding:6px 8px;text-align:left;font-size:12px;color:var(--text-muted);">${window.i18n.t('maintenance_correction') || 'Correction'}</th>
                            </tr></thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                </div>`;
            }

            // Category choices (shared categories need user decision)
            let catChoicesHtml = '';
            if (sharedCats.length > 0) {
                catChoicesHtml = `
                <div style="padding:12px;background:rgba(245,158,11,0.06);border-radius:10px;border:1px solid rgba(245,158,11,0.25);margin-bottom:14px;">
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
                        <span style="font-size:16px;">⚠️</span>
                        <strong style="font-size:13px;color:#f59e0b;">${window.i18n.t('maintenance_cat_choice') || 'Shared categories'}</strong>
                    </div>
                    <p style="font-size:12px;color:var(--text-muted);margin:0 0 10px;line-height:1.4;">
                        ${window.i18n.t('maintenance_cat_choice_desc') || "Ces catégories sont utilisées par des opérations récurrentes ET des dépenses variables ponctuelles. Choisissez l'action pour chaque :"}
                    </p>
                    ${sharedCats.map(c => `
                        <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;margin-bottom:4px;background:var(--bg-surface);border-radius:8px;">
                            <span style="flex:1;font-weight:600;font-size:13px;">${window.escapeHtml(c.name)}</span>
                            <label style="display:flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;padding:4px 8px;border-radius:6px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);">
                                <input type="radio" name="cat_${window.escapeHtml(c.name)}" value="move" checked> ${window.i18n.t('maintenance_cat_move') || 'Move to Fixed charges'}
                            </label>
                            <label style="display:flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;padding:4px 8px;border-radius:6px;background:rgba(99,102,241,0.1);border:1px solid rgba(99,102,241,0.3);">
                                <input type="radio" name="cat_${window.escapeHtml(c.name)}" value="keep"> ${window.i18n.t('maintenance_cat_keep') || 'Keep as Variable'}
                            </label>
                        </div>`).join('')}
                </div>`;
            }

            // Auto-moved categories (informational)
            let autoMovedHtml = '';
            if (nonSharedCats.length > 0) {
                autoMovedHtml = `
                <div style="padding:10px;background:rgba(16,185,129,0.06);border-radius:8px;border:1px solid rgba(16,185,129,0.25);">
                    <div style="font-size:12px;color:#10b981;margin-bottom:4px;font-weight:600;">✅ ${window.i18n.t('maintenance_auto_move') || 'Categories moved automatically'}</div>
                    <p style="font-size:12px;color:var(--text-muted);margin:0;">
                        ${nonSharedCats.map(c => '<span style="background:var(--bg-surface);padding:2px 8px;border-radius:4px;margin-right:4px;font-weight:500;">' + window.escapeHtml(c.name) + '</span>').join('')}
                    </p>
                </div>`;
            }

            const msgHtml = '<div style="max-height:60vh;overflow-y:auto;">' + summaryHtml + sampleHtml + catChoicesHtml + autoMovedHtml + '</div>';

            const ok = await showInlineConfirm(
                window.i18n.t('maintenance_fix_preview') || 'Preview fix',
                msgHtml
            );
            if (!ok) return;

            // Gather cat_moves decisions
            const toMove = sharedCats
                .filter(c => {
                    const radio = document.querySelector<HTMLInputElement>(`input[name="cat_${CSS.escape(c.name)}"][value="move"]`);
                    return radio && radio.checked;
                })
                .map(c => c.name);
            const allMoves = [...nonSharedCats.map(c => c.name), ...toMove];

            const result = await API.post<{tx_fixed: number; cat_fixed: number}>(`/api/maintenance/fix_type_mismatch/apply?cat_moves=${encodeURIComponent(allMoves.join(','))}`);
            showToast(
                (window.i18n.t('maintenance_fix_result') || 'Migration complete: {tx} transactions, {cat} categories corrected.')
                    .replace('{tx}', String(result.tx_fixed))
                    .replace('{cat}', String(result.cat_fixed)),
                'success', 4000
            );
        } catch(e) {
            console.error(e);
            if (btn) { btn.disabled = false; }
            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },

    async auditMisplacedCategories() {
        const btn = document.querySelector<HTMLButtonElement>('#btnAuditMisplacedCategories');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Analyse...'; }
        try {
            const preview = await API.get<CategoryPreview>('/api/maintenance/misplaced_categories/preview');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '🏷️ ' + (window.i18n.t('maintenance_misplaced_cats_btn') || 'Détecter les catégories mal placées');
            }

            if (preview.count === 0 && (!preview.total_tx_mismatches || preview.total_tx_mismatches === 0)) {
                showInlineMessage('✅', window.i18n.t('maintenance_misplaced_cats_none') || 'Aucune catégorie mal placée détectée. Vos catégories et opérations sont parfaitement en phase !');
                return;
            }

            const typeLabels: Record<string, string> = {
                'expense_var': window.i18n.t('type_expense_var') || 'Dépense variable',
                'expense_fixed': window.i18n.t('type_expense_fixed') || 'Charge fixe',
                'income': window.i18n.t('type_income') || 'Recette',
                'transfer': window.i18n.t('type_transfer') || 'Virement'
            };

            const typeColors: Record<string, string> = {
                'expense_var': 'color:var(--color-expense); background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.25);',
                'expense_fixed': 'color:#f59e0b; background:rgba(245,158,11,0.1); border:1px solid rgba(245,158,11,0.25);',
                'income': 'color:#10b981; background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.25);',
                'transfer': 'color:var(--accent, #6366f1); background:rgba(99,102,241,0.1); border:1px solid rgba(99,102,241,0.25);'
            };

            // Summary section
            let summaryHtml = `
                <div style="background:var(--bg-surface);border-radius:10px;padding:14px;margin-bottom:14px;border:1px solid var(--border-color);">
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                        <span style="font-size:20px;">🔍</span>
                        <strong style="font-size:14px;">${window.i18n.t('maintenance_summary') || "Résumé de l'analyse"}</strong>
                    </div>
                    <p style="margin:0;font-size:13px;color:var(--text-muted);line-height:1.5;">
                        <strong style="color:var(--text-main);">${preview.count}</strong>
                        ${window.i18n.t('maintenance_misplaced_cats_summary') || "anomalie(s) de catégorie détectée(s) : le type déclaré ne correspond pas aux flux réels des opérations."}
                    </p>
                </div>`;

            // Category cards
            let cardsHtml = '';
            if (preview.categories && preview.categories.length > 0) {
                cardsHtml = preview.categories.map((c, idx) => {
                    const curStyle = typeColors[c.current_type] || '';
                    const sugStyle = typeColors[c.suggested_type] || '';
                    const curLabel = typeLabels[c.current_type] || c.current_type;
                    const sugLabel = typeLabels[c.suggested_type] || c.suggested_type;

                    const sampleRows = (c.sample || []).map(tx => `
                        <tr style="font-size:12px;color:var(--text-muted);">
                            <td style="padding:3px 6px;border-bottom:1px solid var(--border-color);">${tx.date}</td>
                            <td style="padding:3px 6px;border-bottom:1px solid var(--border-color);">${window.escapeHtml(tx.description)}</td>
                            <td style="padding:3px 6px;border-bottom:1px solid var(--border-color);text-align:right;font-weight:600;">${formatCurrency(tx.amount)}</td>
                        </tr>
                    `).join('');

                    return `
                    <div style="background:var(--bg-surface);border-radius:10px;padding:14px;margin-bottom:12px;border:1px solid var(--border-color);">
                        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
                            <div style="display:flex;align-items:center;gap:8px;">
                                <strong style="font-size:15px;color:var(--text-main);">🏷️ ${window.escapeHtml(c.name)}</strong>
                                <span style="font-size:12px;padding:2px 8px;border-radius:12px;font-weight:600;${curStyle}">${curLabel}</span>
                                <span style="font-size:13px;color:var(--text-muted);">➔</span>
                                <span style="font-size:12px;padding:2px 8px;border-radius:12px;font-weight:600;${sugStyle}">${sugLabel}</span>
                            </div>
                            <span style="font-size:12px;color:var(--text-muted);font-weight:500;">${c.total_txs} op. • ${c.templates_count} récurrence(s)</span>
                        </div>
                        
                        <p style="font-size:12.5px;color:var(--text-muted);margin:0 0 10px;line-height:1.4;">
                            ⚠️ ${window.escapeHtml(c.reason)}
                        </p>

                        ${sampleRows ? `
                        <div style="margin-bottom:10px;border-radius:6px;overflow:hidden;border:1px solid var(--border-color);">
                            <table style="width:100%;border-collapse:collapse;background:var(--bg-main);">
                                <thead>
                                    <tr style="background:var(--bg-surface);font-size:12px;color:var(--text-muted);text-transform:uppercase;">
                                        <th style="padding:4px 6px;text-align:left;">Date</th>
                                        <th style="padding:4px 6px;text-align:left;">Description</th>
                                        <th style="padding:4px 6px;text-align:right;">Montant</th>
                                    </tr>
                                </thead>
                                <tbody>${sampleRows}</tbody>
                            </table>
                        </div>` : ''}

                        <div style="display:flex;align-items:center;gap:12px;background:var(--bg-main);padding:8px 12px;border-radius:8px;">
                            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;font-weight:600;color:#10b981;">
                                <input type="radio" name="misplaced_cat_${idx}" value="${c.suggested_type}" checked data-cat="${window.escapeHtml(c.name)}">
                                <span>${(window.i18n.t('maintenance_misplaced_cats_reclassify_to') || 'Reclasser en « {type} » (recommandé)').replace('{type}', sugLabel)}</span>
                            </label>
                            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;color:var(--text-muted);">
                                <input type="radio" name="misplaced_cat_${idx}" value="${c.current_type}" data-cat="${window.escapeHtml(c.name)}">
                                <span>${(window.i18n.t('maintenance_misplaced_cats_keep') || 'Conserver le type actuel ({type})').replace('{type}', curLabel)}</span>
                            </label>
                        </div>
                    </div>`;
                }).join('');
            }

            // Sync options checkbox
            let syncOptionsHtml = `
                <div style="margin-top:14px;padding:12px;background:rgba(99,102,241,0.06);border-radius:8px;border:1px solid rgba(99,102,241,0.2);">
                    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;font-weight:500;">
                        <input type="checkbox" id="misplacedCatSyncAllTx" checked>
                        <span>${(window.i18n.t('maintenance_misplaced_cats_sync_all_mismatches') || 'Corriger également les {count} opération(s) isolées dont le type diffère de leur catégorie').replace('{count}', String(preview.total_tx_mismatches || 0))}</span>
                    </label>
                </div>`;

            const msgHtml = '<div style="max-height:60vh;overflow-y:auto;padding-right:4px;">' + summaryHtml + cardsHtml + syncOptionsHtml + '</div>';

            const ok = await showInlineConfirm(
                window.i18n.t('maintenance_misplaced_cats_title') || 'Diagnostic & Reclassement des catégories',
                msgHtml
            );
            if (!ok) return;

            // Collect decisions
            const fixes: {category: string; new_type: string}[] = [];
            (preview.categories || []).forEach((c, idx) => {
                const selectedRadio = document.querySelector<HTMLInputElement>(`input[name="misplaced_cat_${idx}"]:checked`);
                if (selectedRadio) {
                    fixes.push({
                        category: c.name,
                        new_type: selectedRadio.value
                    });
                }
            });

            const syncAll = document.querySelector<HTMLInputElement>('#misplacedCatSyncAllTx')?.checked ?? true;

            const res = await API.post<{categories_fixed: number; transactions_fixed: number; templates_fixed: number}>('/api/maintenance/misplaced_categories/apply', {
                fixes: fixes,
                sync_all_tx_types: syncAll
            });

            showToast(
                (window.i18n.t('maintenance_misplaced_cats_result') || 'Reclassement terminé : {cats} catégorie(s), {txs} opération(s) et {tmpls} modèle(s) mis à jour.')
                    .replace('{cats}', String(res.categories_fixed))
                    .replace('{txs}', String(res.transactions_fixed))
                    .replace('{tmpls}', String(res.templates_fixed)),
                'success', 5000
            );

            // Zero F5 reactive updates
            window.dispatchEvent(new CustomEvent('categories-changed'));
            window.dispatchEvent(new CustomEvent('transactions-changed'));
            window.dispatchEvent(new CustomEvent('stats-changed'));
        } catch(e) {
            console.error(e);
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '🏷️ ' + (window.i18n.t('maintenance_misplaced_cats_btn') || 'Détecter les catégories mal placées');
            }
            showInlineMessage(window.i18n.t('title_error') || 'Erreur', errorMessage(e));
        }
    },

    async cleanOrphanRecurrences() {
        const btn = document.querySelector<HTMLButtonElement>('#btnCleanOrphanRecurrences');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Analyse...'; }
        try {
            const preview = await API.get<GroupPreview<RecurrenceGroup & {is_closed: boolean}>>('/api/maintenance/orphan_recurrences/preview');
            if (btn) { btn.disabled = false; btn.innerHTML = '🧹 ' + (window.i18n.t('maintenance_orphan_btn') || 'Clean up orphan recurrences'); }

            if (preview.count === 0) {
                showInlineMessage('✅', window.i18n.t('maintenance_orphan_none') || 'No orphan recurrences detected. Everything is in order!');
                return;
            }

            // Build per-transaction review modal with checkboxes
            let contentHtml = `
                <div style="max-height:60vh;overflow-y:auto;">
                    <div style="background:var(--bg-surface);border-radius:10px;padding:14px;margin-bottom:14px;border:1px solid var(--border-color);">
                        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                            <span style="font-size:20px;">🔍</span>
                            <strong style="font-size:14px;">${window.i18n.t('maintenance_orphan_summary') || "Résumé de l'analyse"}</strong>
                        </div>
                        <p style="margin:0;font-size:13px;color:var(--text-muted);line-height:1.5;">
                            <strong style="color:var(--text-main);">${preview.count}</strong>
                            ${window.i18n.t('maintenance_orphan_summary_desc') || "opération(s) générées automatiquement pour des récurrences qui n'ont aucune transaction rapprochée la même année. Ces opérations ont probablement été créées par erreur."}
                        </p>
                    </div>

                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
                        <span style="font-size:12px;font-weight:600;color:var(--text-muted);text-transform:uppercase;">
                            ${window.i18n.t('maintenance_orphan_select_label') || 'Select transactions to delete'}
                        </span>
                        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;font-weight:600;color:var(--primary-color);">
                            <input type="checkbox" id="orphanSelectAll" checked onchange="document.querySelectorAll('.orphan-tx-cb').forEach(cb => { cb.checked = this.checked; })">
                            ${window.i18n.t('wizard_tooltip_select_all') || 'Select all'}
                        </label>
                    </div>`;

            preview.groups.forEach(group => {
                const closedBadge = group.is_closed
                    ? `<span style="background:rgba(239,68,68,0.15);color:#ef4444;padding:2px 8px;border-radius:4px;font-size:12px;font-weight:700;margin-left:8px;">${window.i18n.t('badge_closed') || 'Closed'}</span>`
                    : '';

                contentHtml += `
                    <div style="margin-bottom:12px;border:1px solid var(--border-color);border-radius:10px;overflow:hidden;">
                        <div style="padding:10px 14px;background:var(--bg-surface);border-bottom:1px solid var(--border-color);display:flex;align-items:center;gap:8px;">
                            <span style="font-size:14px;">🔄</span>
                            <strong style="font-size:13px;">${window.escapeHtml(group.template_description)}</strong>
                            ${closedBadge}
                            <span style="margin-left:auto;font-size:12px;color:var(--text-muted);">${group.transactions.length} op.</span>
                        </div>
                        <div style="padding:0;">`;

                contentHtml += transactionRows(group.transactions, 'orphan');

                contentHtml += `
                        </div>
                    </div>`;
            });

            contentHtml += `
                    <div style="padding:10px;background:rgba(239,68,68,0.06);border-radius:8px;border:1px solid rgba(239,68,68,0.2);margin-top:8px;">
                        <p style="font-size:12px;color:#ef4444;margin:0;font-weight:500;">
                            ⚠️ ${window.i18n.t('maintenance_orphan_warning') || 'Checked transactions will be permanently deleted. Reconciled transactions can never be deleted.'}
                        </p>
                    </div>
                </div>`;

            const ok = await showInlineConfirm(
                window.i18n.t('maintenance_orphan_preview_title') || 'Orphan recurrence cleanup',
                contentHtml
            );
            if (!ok) return;

            // Gather selected IDs
            const selectedIds = selectedIdsFor('orphan');

            if (selectedIds.length === 0) {
                showToast(window.i18n.t('maintenance_orphan_none_selected') || 'No transaction selected.', 'info');
                return;
            }

            const result = await API.post<{deleted: number}>('/api/maintenance/orphan_recurrences/cleanup', selectedIds);
            showToast(
                (window.i18n.t('maintenance_orphan_result') || '{count} transaction(s) deleted.')
                    .replace('{count}', String(result.deleted)),
                'success', 4000
            );

            // Refresh sidebar to update balances
            if (window.app && window.app.refreshSidebar) window.app.refreshSidebar();

        } catch(e) {
            console.error(e);
            if (btn) { btn.disabled = false; }
            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },

    async convertZeroedToSkipped() {
        const btn = document.querySelector<HTMLButtonElement>('#btnConvertZeroedToSkipped');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Analyse...'; }
        try {
            const preview = await API.get<GroupPreview<RecurrenceGroup & {template_id: number; fallback_amount: number | null}>>('/api/maintenance/convert_zeroed_to_skipped/preview');
            if (btn) { btn.disabled = false; btn.innerHTML = '🔄 ' + (window.i18n.t('maintenance_convert_zeroed_btn') || 'Convert 0€ transactions to Skipped'); }

            if (preview.count === 0) {
                showInlineMessage('✅', window.i18n.t('maintenance_convert_zeroed_none') || 'No transactions to convert. Everything is in order!');
                return;
            }

            // Build per-transaction review modal with checkboxes
            const actionText = (window.i18n.t('maintenance_convert_zeroed_action_desc') || "En cochant ces transactions ({count} détectée(s)), elles seront converties en échéances proprement « Ignorées » (passées/suspendues). Cela permet à votre récurrence de rester active et de continuer à générer les mois suivants à leur montant normal.")
                .replace('{count}', String(preview.count));
            const opsSuffix = window.i18n.t('maintenance_convert_zeroed_ops') || 'op.';

            let contentHtml = `
                <div style="max-height:60vh;overflow-y:auto; text-align: left;">
                    <div style="background:var(--bg-surface);border-radius:10px;padding:14px;margin-bottom:14px;border:1px solid var(--border-color);line-height:1.4;">
                        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                            <span style="font-size:20px;">💡</span>
                            <strong style="font-size:14px;color:var(--accent);">${window.i18n.t('maintenance_convert_zeroed_why') || 'Pourquoi cette action ?'}</strong>
                        </div>
                        <p style="margin:0 0 10px 0;font-size:13px;color:var(--text-muted);">
                            ${window.i18n.t('maintenance_convert_zeroed_desc_1') || "Auparavant, pour suspendre temporairement un abonnement ou une récurrence (ex. Audible mis en pause pendant 3 mois), la seule solution consistait à mettre manuellement à 0,00 € le montant de l'échéance."}
                        </p>
                        <p style="margin:0 0 10px 0;font-size:13px;color:var(--text-muted);">
                            ${window.i18n.t('maintenance_convert_zeroed_desc_2') || "Cependant, ces montants à 0 € induisent en erreur les algorithmes de maintenance qui croient que la récurrence est définitivement fermée/abandonnée, provoquant des auto-clôtures ou de fausses détections d'orphelines."}
                        </p>
                        <p style="margin:0;font-size:13px;color:var(--text-muted);">
                            <strong>${window.i18n.t('maintenance_convert_zeroed_action_label') || 'Action de la conversion :'}</strong> ${actionText}
                        </p>
                    </div>

                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
                        <span style="font-size:12px;font-weight:600;color:var(--text-muted);text-transform:uppercase;">
                            ${window.i18n.t('maintenance_convert_zeroed_select_label') || 'Sélectionnez les transactions à convertir'}
                        </span>
                        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;font-weight:600;color:var(--primary-color);">
                            <input type="checkbox" id="convertSelectAll" checked onchange="document.querySelectorAll('.convert-tx-cb').forEach(cb => { cb.checked = this.checked; })">
                            ${window.i18n.t('maintenance_convert_zeroed_select_all') || 'Tout sélectionner'}
                        </label>
                    </div>`;

            preview.groups.forEach(group => {
                const fallbackHtml = group.fallback_amount != null
                    ? `<span style="margin-left:8px;font-size:12px;color:var(--success-color);font-weight:500;">→ ${formatCurrency(group.fallback_amount)}</span>`
                    : '';
                contentHtml += `
                    <div style="margin-bottom:12px;border:1px solid var(--border-color);border-radius:10px;overflow:hidden;" id="wizard-group-${group.template_id}">
                        <div style="padding:10px 14px;background:var(--bg-surface);border-bottom:1px solid var(--border-color);display:flex;align-items:center;gap:8px;">
                            <span style="font-size:14px;">🔄</span>
                            <strong style="font-size:13px;">${window.escapeHtml(group.template_description)}</strong>
                            ${fallbackHtml}
                            <span style="margin-left:auto;font-size:12px;color:var(--text-muted);">${group.transactions.length} ${opsSuffix}</span>
                            <button type="button" class="wizard-close-tpl-btn" data-tpl-id="${group.template_id}" data-tpl-name="${window.escapeHtml(group.template_description)}" title="${window.i18n.t('maintenance_close_recurrence_tooltip') || 'Fermer définitivement cette récurrence. Elle ne générera plus de nouvelles échéances.'}" style="margin-left:8px;background:none;border:1px solid var(--danger-color);color:var(--danger-color);border-radius:6px;padding:3px 10px;font-size:12px;cursor:pointer;display:flex;align-items:center;gap:4px;transition:all .15s;white-space:nowrap;" onmouseover="this.style.background='var(--danger-color)';this.style.color='#fff'" onmouseout="this.style.background='none';this.style.color='var(--danger-color)'"
                            >🚫 ${window.i18n.t('maintenance_close_recurrence') || 'Fermer'}</button>
                        </div>
                        <div style="padding:0;">`;

                contentHtml += transactionRows(group.transactions, 'convert');

                contentHtml += `
                        </div>
                    </div>`;
            });

            contentHtml += `</div>`;

            // Attach close-recurrence button handlers via event delegation on the modal
            const _attachCloseHandlers = () => {
                document.querySelectorAll<HTMLButtonElement>('.wizard-close-tpl-btn').forEach(btn => {
                    btn.onclick = async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const tplId = btn.dataset.tplId;
                        const tplName = btn.dataset.tplName;
                        btn.disabled = true;
                        btn.textContent = '⏳...';
                        try {
                            await API.post(`/api/maintenance/close_template/${tplId}`);
                            const groupEl = document.getElementById(`wizard-group-${tplId}`);
                            if (groupEl) {
                                groupEl.style.transition = 'opacity 0.3s, max-height 0.3s';
                                groupEl.style.opacity = '0';
                                groupEl.style.maxHeight = '0';
                                groupEl.style.overflow = 'hidden';
                                groupEl.style.marginBottom = '0';
                                groupEl.style.borderWidth = '0';
                                setTimeout(() => groupEl.remove(), 350);
                                // Uncheck removed transactions from select-all logic
                                groupEl.querySelectorAll<HTMLInputElement>('.convert-tx-cb').forEach(cb => cb.checked = false);
                            }
                            showToast(
                                (window.i18n.t('maintenance_close_recurrence_confirm') || 'La récurrence « {name} » a été fermée.')
                                    .replace('{name}', tplName ?? ''),
                                'success', 4000
                            );
                        } catch (err) {
                            console.error(err);
                            btn.disabled = false;
                            btn.textContent = '🚫 ' + (window.i18n.t('maintenance_close_recurrence') || 'Fermer');
                            showToast('Erreur', 'error');
                        }
                    };
                });
            };
            // Queue handler attachment after DOM render
            setTimeout(_attachCloseHandlers, 50);

            const ok = await showInlineConfirm(
                window.i18n.t('maintenance_convert_zeroed_title') || "Assainir les échéances suspendues à 0 €",
                contentHtml
            );
            if (!ok) return;

            const selectedIds = selectedIdsFor('convert');
            if (selectedIds.length === 0) {
                showToast('Aucune transaction sélectionnée.', 'info');
                return;
            }
            try {
                const result = await API.post<{converted: number}>('/api/maintenance/convert_zeroed_to_skipped/apply', selectedIds);
                showToast(
                    (window.i18n.t('maintenance_convert_zeroed_result') || '{count} transaction(s) converted.')
                        .replace('{count}', String(result.converted)),
                    'success', 4000
                );
                if (window.app && window.app.refreshSidebar) window.app.refreshSidebar();
            } catch (e) {
                console.error(e);
                showToast("Erreur lors de la conversion", "error");
            }
        } catch(e) {
            console.error(e);
            if (btn) { btn.disabled = false; }
            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },
};
