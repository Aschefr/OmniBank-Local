import {reviewRecurrences,type MaintenanceTransaction,type RecurrenceGroup} from './MaintenanceReview';
import {errorMessage} from '../banking/vault';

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
            const preview = await API.get<{count:number;groups:RecurrenceGroup[]}>('/api/maintenance/orphan_recurrences/preview');
            if (btn) { btn.disabled = false; btn.innerHTML = '🧹 ' + (window.i18n.t('maintenance_orphan_btn') || 'Clean up orphan recurrences'); }

            if (preview.count === 0) {
                showInlineMessage('✅', window.i18n.t('maintenance_orphan_none') || 'No orphan recurrences detected. Everything is in order!');
                return;
            }

            const selectedIds=await reviewRecurrences({kind:'orphan',...preview,t:key=>window.i18n.t(key),money:formatCurrency});
            if (!selectedIds) return;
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
            const preview = await API.get<{count:number;groups:RecurrenceGroup[]}>('/api/maintenance/convert_zeroed_to_skipped/preview');
            if (btn) { btn.disabled = false; btn.innerHTML = '🔄 ' + (window.i18n.t('maintenance_convert_zeroed_btn') || 'Convert 0€ transactions to Skipped'); }

            if (preview.count === 0) {
                showInlineMessage('✅', window.i18n.t('maintenance_convert_zeroed_none') || 'No transactions to convert. Everything is in order!');
                return;
            }

            const selectedIds=await reviewRecurrences({kind:'convert',...preview,t:key=>window.i18n.t(key),money:formatCurrency,
                closeTemplate:async group=>{
                    try {
                        await API.post('/api/maintenance/close_template/'+group.template_id);
                        showToast(window.i18n.t('maintenance_close_recurrence_confirm').replace('{name}',group.template_description),'success',4000);
                        return true;
                    } catch(err) {
                        console.error('[Maintenance] Échec de la fermeture de la récurrence',err);
                        showToast(window.i18n.t('title_error'),'error');
                        return false;
                    }
                }});
            if (!selectedIds) return;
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
