export const wizardStyles = `
            body:has(#setupWizardOverlay) #bankSyncGlobalModalsContainer { position:relative; z-index:10001; }
            .wiz-scene { display:flex; gap:12px; align-items:flex-start; padding:12px 14px; margin-bottom:10px;
                background:var(--bg-base); border:1px solid var(--border-color); border-radius:12px; text-align:left;
                opacity:0; transform:translateY(10px); transition:opacity .45s ease, transform .45s ease; }
            .wiz-scene.visible { opacity:1; transform:none; }
            .wiz-scene-icon { font-size:24px; line-height:1; }
            .wiz-scene-title { font-weight:700; font-size:13px; color:var(--text-main); }
            .wiz-scene-desc { font-size:12px; color:var(--text-muted); margin-top:3px; line-height:1.45; }
            .wiz-scene-tag { display:inline-block; margin-top:6px; font-size:10.5px; font-weight:700; padding:2px 8px;
                border-radius:999px; background:rgba(var(--accent-rgb), .14); color:var(--accent); }
            /* In-flow strip under the header: pushes content down instead of covering it. */
            .demo-banner { flex-shrink:0; display:flex; gap:8px 12px; align-items:center; flex-wrap:wrap;
                justify-content:center; padding:6px 16px; background:var(--accent-subtle, rgba(var(--accent-rgb), .14));
                border-bottom:1px solid var(--accent-border, rgba(var(--accent-rgb), .35)); color:var(--text-main); font-size:13px; }
            .demo-banner-text { line-height:1.3; }
            .demo-banner-actions { display:flex; gap:8px; }
            .demo-banner-btn { border:1px solid var(--border-color); background:var(--bg-surface, transparent); color:var(--text-main);
                border-radius:8px; padding:4px 12px; min-height:30px; cursor:pointer; font-size:12px; font-weight:600; }
            .demo-banner-btn:hover { border-color:var(--accent); }
            .demo-banner-btn:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
            .demo-banner-btn.danger { color:var(--danger, #ff5630); border-color:var(--danger, #ff5630); }
            @media (max-width: 768px) {
                .demo-banner { justify-content:space-between; padding:8px 12px; }
                .demo-banner-btn { min-height:40px; font-size:13px; }
            }
        `;
