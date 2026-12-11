import {IconText} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
import type {Mapping, smartLabels} from './smartLabels';

type Actions = Pick<typeof smartLabels, 'toggleMappingStatus' | 'toggleManual' | 'toggleMultiMapping' | 'deleteMapping'> & {openEditModal(id:number):void};
interface RowProps {m: Mapping; actions: Actions}

function DeleteRule({remove}: {remove(): void}) {
    return <button className="btn btn-secondary" onClick={remove} title={window.i18n?.t('btn_delete') || 'Supprimer'} style={{padding: '2px 6px', fontSize: '12px', height: '26px', color: 'var(--text-muted)', borderRadius: '6px', cursor: 'pointer'}}>
        ✕<span className="sl-act-label">{window.i18n?.t('btn_delete') || 'Supprimer'}</span>
    </button>;
}

export function SmartLabelRow({m, actions}: RowProps) {
    if (m.is_ignored) {
        const customDesc = m.clean_description
            ? (<><span style={{color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '12px', textDecoration: 'line-through 1px color-mix(in srgb, var(--danger) 40%, transparent)'}}>{m.clean_description}</span> <span style={{fontSize: '12px', color: 'var(--danger)', opacity: '0.8'}}>({window.i18n?.t('smart_label_ignored_badge') || '🚫 Ignoré'})</span></>)
            : (<span style={{color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '12px'}}>{window.i18n?.t('smart_label_ignored_desc') || 'Ne jamais faire de suggestion automatique'}</span>);

        return (<tr style={{borderBottom: '1px solid var(--border-color)', background: 'color-mix(in srgb, var(--danger) 2.5%, transparent)'}}>
                <td style={{padding: '8px 12px', fontFamily: 'monospace', fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} title={m.raw_pattern}>
                    {m.raw_pattern}
                </td>
                <td style={{padding: '8px 12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                    {customDesc}
                </td>
                <td style={{padding: '8px 12px'}}>
                    <button type="button" onClick={() => actions.toggleMappingStatus(m.id)} title={window.i18n?.t('smart_label_toggle_to_map') || 'Cliquer pour basculer en statut Associé'} style={{cursor: 'pointer', border: '1px solid color-mix(in srgb, var(--danger) 30%, transparent)', background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)', padding: '2px 8px', borderRadius: '6px', fontWeight: '600', fontSize: '12px', transition: 'transform 0.1s, background 0.15s', display: 'inline-flex', alignItems: 'center', gap: '4px'}}>
                        <IconText text={window.i18n?.t('smart_label_ignored_badge') || '🚫 Ignoré'}/>
                    </button>
                </td>
                <td style={{padding: '8px 6px', textAlign: 'center'}}>
                    <span className="badge" style={{background: 'rgba(148, 163, 184, 0.15)', color: 'var(--text-muted)', fontWeight: '700', fontSize: '12px', padding: '2px 8px', borderRadius: '6px'}}>
                        {m.match_count || 1}
                    </span>
                </td>
                <td className="col-actions" style={{padding: '8px 12px', textAlign: 'right', overflow: 'visible'}}>
                    <div style={{display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px'}}>
                        <button className="btn btn-secondary" onClick={() => actions.toggleMappingStatus(m.id)} title={window.i18n?.t('smart_label_toggle_to_map') || 'Passer en statut Associé'} style={{padding: '2px 8px', fontSize: '12px', height: '26px', color: 'var(--success)', borderColor: 'color-mix(in srgb, var(--success) 30%, transparent)', background: 'color-mix(in srgb, var(--success) 8%, transparent)', display: 'inline-flex', alignItems: 'center', gap: '4px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer'}}>
                            <LineIcon name="tag"/> <span style={{fontSize: '12px'}}>{window.i18n?.t('smart_label_btn_map') || 'Associer'}</span>
                        </button>
                        <DeleteRule remove={() => actions.deleteMapping(m.id)}/>
                    </div>
                </td>
            </tr>);
    }

    if (m.is_gateway_inactive) return <GatewayRow m={m} actions={actions}/>;

    const originBadge = m.is_manual
        ? (<button type="button" className="badge" onClick={() => actions.toggleManual(m.id)} title={window.i18n?.t('smart_label_btn_demote_tip') || 'Règle sanctuarisée (cliquer pour repasser en auto)'} style={{cursor: 'pointer', border: '1px solid color-mix(in srgb, var(--success) 40%, transparent)', background: 'color-mix(in srgb, var(--success) 15%, transparent)', color: 'var(--success)', fontWeight: '700', fontSize: '12px', padding: '2px 7px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '2px', transition: 'transform 0.1s ease'}}><IconText text={window.i18n?.t('smart_label_badge_manual') || '🛡️ Manuelle'}/></button>)
        : (<button type="button" className="badge" onClick={() => actions.toggleManual(m.id)} title={window.i18n?.t('smart_label_btn_promote_tip') || 'Règle auto-apprise (cliquer pour sanctuariser en manuelle)'} style={{cursor: 'pointer', border: '1px solid rgba(var(--accent-rgb),  0.35)', background: 'rgba(var(--accent-rgb),  0.12)', color: 'var(--accent)', fontWeight: '600', fontSize: '12px', padding: '2px 7px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '2px', transition: 'transform 0.1s ease'}}><IconText text={window.i18n?.t('smart_label_badge_auto') || '🤖 Auto'}/></button>);

    let catDisplay;
    if (m.is_multi_category) {
        catDisplay = (<><button type="button" className="badge" onClick={() => actions.openEditModal(m.id)} style={{cursor: 'pointer', border: '1px solid color-mix(in srgb, var(--warning) 40%, transparent)', background: 'color-mix(in srgb, var(--warning) 15%, transparent)', color: 'var(--warning)', padding: '2px 8px', borderRadius: '6px', fontWeight: '600', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', transition: 'transform 0.1s ease'}} title={window.i18n?.t('smart_label_multi_click_tip') || 'Marchand multi-catégories (cliquer pour modifier ou assigner une catégorie)'}><IconText text={window.i18n?.t('smart_label_badge_multi') || '🔀 Multi'}/></button> {originBadge}</>);
    } else if (m.category) {
        catDisplay = (<><button type="button" className="badge" onClick={() => actions.openEditModal(m.id)} style={{cursor: 'pointer', border: '1px solid rgba(var(--accent-rgb),  0.3)', background: 'rgba(var(--accent-rgb),  0.12)', color: 'var(--accent)', padding: '2px 8px', borderRadius: '6px', fontWeight: '600', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', transition: 'transform 0.1s ease'}} title={window.i18n?.t('smart_label_cat_click_tip') || 'Cliquer pour modifier la catégorie ou le nom'}><LineIcon name="tag"/> {m.category}</button> {originBadge}</>);
    } else {
        catDisplay = (<><button type="button" className="badge" onClick={() => actions.openEditModal(m.id)} style={{cursor: 'pointer', border: '1px dashed var(--border-color)', background: 'transparent', color: 'var(--text-muted)', padding: '2px 8px', borderRadius: '6px', fontStyle: 'italic', fontSize: '12px'}} title={window.i18n?.t('smart_label_cat_click_tip') || 'Cliquer pour assigner une catégorie'}>—</button> {originBadge}</>);
    }

    const promoteBtn = (<button className="btn btn-secondary" onClick={() => actions.toggleManual(m.id)} title={m.is_manual ? (window.i18n?.t('smart_label_btn_demote_tip') || 'Règle sanctuarisée (cliquer pour repasser en auto)') : (window.i18n?.t('smart_label_btn_promote_tip') || 'Sanctuariser cette règle')} style={{padding: '2px 6px', fontSize: '12px', height: '26px', color: m.is_manual ? 'var(--success)' : 'var(--text-muted)', borderColor: m.is_manual ? 'color-mix(in srgb, var(--success) 40%, transparent)' : 'var(--border-color)', background: m.is_manual ? 'color-mix(in srgb, var(--success) 15%, transparent)' : 'rgba(255, 255, 255, 0.04)', display: 'inline-flex', alignItems: 'center', borderRadius: '6px', fontWeight: '700', cursor: 'pointer'}}>
            <LineIcon name="shield-check"/><span className="sl-act-label">{m.is_manual ? (window.i18n?.t('smart_label_act_protected') || 'Protégée') : (window.i18n?.t('smart_label_act_protect') || 'Protéger')}</span>
        </button>);

    const toggleMultiBtn = (<button className="btn btn-secondary" onClick={() => actions.toggleMultiMapping(m.id)} title={m.is_multi_category ? (window.i18n?.t('smart_label_btn_unmulti_tip') || 'Mode multi-catégories actif (cliquer pour rétablir une catégorie)') : (window.i18n?.t('smart_label_btn_multi_tip') || 'Bascule Multi-catégories')} style={{padding: '2px 6px', fontSize: '12px', height: '26px', color: m.is_multi_category ? 'var(--warning)' : 'var(--text-muted)', borderColor: m.is_multi_category ? 'color-mix(in srgb, var(--warning) 40%, transparent)' : 'var(--border-color)', background: m.is_multi_category ? 'color-mix(in srgb, var(--warning) 15%, transparent)' : 'rgba(255, 255, 255, 0.04)', display: 'inline-flex', alignItems: 'center', borderRadius: '6px', fontWeight: '700', cursor: 'pointer'}}>
            <LineIcon name="arrows-left-right"/><span className="sl-act-label">{window.i18n?.t('smart_label_act_multi') || 'Multi-catégories'}</span>
        </button>);

    const editBtn = (<button className="btn btn-secondary" onClick={() => actions.openEditModal(m.id)} title={window.i18n?.t('smart_label_btn_edit_tip') || 'Modifier cette règle'} style={{padding: '2px 6px', fontSize: '12px', height: '26px', color: 'var(--accent)', borderColor: 'rgba(var(--accent-rgb),  0.3)', background: 'rgba(var(--accent-rgb),  0.08)', display: 'inline-flex', alignItems: 'center', borderRadius: '6px', fontWeight: '600', cursor: 'pointer'}}>
            <LineIcon name="pencil-simple"/><span className="sl-act-label">{window.i18n?.t('smart_label_act_edit') || 'Modifier'}</span>
        </button>);

    return (<tr style={{borderBottom: '1px solid var(--border-color)'}}>
            <td style={{padding: '8px 12px', fontFamily: 'monospace', fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} title={m.raw_pattern}>
                {m.raw_pattern}
            </td>
            <td style={{padding: '8px 12px', fontWeight: '600', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer'}} title="Double-cliquer pour modifier" onDoubleClick={() => actions.openEditModal(m.id)}>
                {m.clean_description}
            </td>
            <td style={{padding: '8px 12px'}}>
                {catDisplay}
            </td>
            <td style={{padding: '8px 6px', textAlign: 'center'}}>
                <span className="badge" style={{background: 'color-mix(in srgb, var(--success) 12%, transparent)', color: 'var(--success)', fontWeight: '700', fontSize: '12px', padding: '2px 8px', borderRadius: '6px'}}>
                    {m.match_count || 1}
                </span>
            </td>
            <td className="col-actions" style={{padding: '8px 12px', textAlign: 'right', overflow: 'visible'}}>
                <div style={{display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px'}}>
                    {promoteBtn}
                    {toggleMultiBtn}
                    {editBtn}
                    <button className="btn btn-secondary" onClick={() => actions.toggleMappingStatus(m.id)} title={window.i18n?.t('smart_label_toggle_to_ignore') || 'Passer en statut Ignoré'} style={{padding: '2px 6px', fontSize: '12px', height: '26px', color: 'var(--danger)', borderColor: 'color-mix(in srgb, var(--danger) 30%, transparent)', background: 'color-mix(in srgb, var(--danger) 8%, transparent)', display: 'inline-flex', alignItems: 'center', borderRadius: '6px', fontWeight: '600', cursor: 'pointer'}}>
                        <LineIcon name="x-circle"/><span className="sl-act-label">{window.i18n?.t('smart_label_act_ignore') || 'Ignorer'}</span>
                    </button>
                    <DeleteRule remove={() => actions.deleteMapping(m.id)}/>
                </div>
            </td>
        </tr>);
}

function GatewayRow({m, actions}: RowProps) {
        const t = (k:string, f:string) => window.i18n?.t(k) || f;
        const tip = t('smart_label_gateway_inactive_tip', "Libellé d'un intermédiaire de paiement (PayPal, SumUp…) : cette règle n'est plus appliquée. Ces paiements sont nommés d'après les paiements déjà nommés du même montant, vers le même jour du mois.");
        return (<tr className="sl-row-inactive" title={tip}>
                <td className="sl-inactive-pattern" title={m.raw_pattern}>{m.raw_pattern}</td>
                <td className="sl-inactive-name"><span className="sl-inactive-old">{m.clean_description}</span>
                    <span className="sl-inactive-why">{t('smart_label_gateway_inactive_why', 'Plus appliquée : ce libellé ne dit pas qui a été payé.')}</span></td>
                <td><span className="sl-inactive-badge"><svg className="ico" width="13" height="13" aria-hidden="true"><use href="#ni-pause-circle"/></svg>{t('smart_label_gateway_inactive_badge', 'Inactive')}</span></td>
                <td style={{padding: '8px 6px', textAlign: 'center'}}><span className="badge sl-inactive-count">{m.match_count || 1}</span></td>
                <td className="col-actions" style={{padding: '8px 12px', textAlign: 'right', overflow: 'visible'}}>
                    <div style={{display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px'}}>
                        <button className="btn btn-secondary sl-inactive-btn" onClick={() => actions.toggleMappingStatus(m.id)} title={t('smart_label_act_to_exclusion_tip', 'Ne jamais proposer de nom pour ce libellé')}>
                            <LineIcon name="x-circle"/><span className="sl-act-label">{t('smart_label_act_to_exclusion', 'Transformer en exclusion')}</span>
                        </button>
                        <button className="btn btn-secondary sl-inactive-btn" onClick={() => actions.deleteMapping(m.id)} title={t('btn_delete', 'Supprimer')}>
                            ✕<span className="sl-act-label">{t('btn_delete', 'Supprimer')}</span>
                        </button>
                    </div>
                </td>
            </tr>);
}
