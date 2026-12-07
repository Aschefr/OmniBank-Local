"""
Test de validation des adaptations visuelles, de la mise en lumière loupe et des accordéons de l'Auto-Pilote.
"""
import os
import re
from pathlib import Path

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ALL_OPERATIONS_JS = os.path.join(BASE_DIR, "frontend", "transactions", "allOperations.ts")
AUTOPILOT_OVERRIDES = os.path.join(BASE_DIR, "frontend", "autopilot", "overrides.ts")
AUTOPILOT_CSS = os.path.join(BASE_DIR, "static", "css", "views", "autopilot.css")
TABLES_CSS = os.path.join(BASE_DIR, "static", "css", "components", "tables.css")


def test_all_operations_highlight_integrity():
    with open(ALL_OPERATIONS_JS, "r", encoding="utf-8") as f:
        content = f.read()

    # 1. targetTx must be searched in this.transactions, NOT this.txs
    assert "this.transactions || []).find(t => String(t.id) === String(txId))" in content
    assert "this.txs || []" not in content

    # React mounts the virtual body used by the controller to reveal the requested row.
    screen = (Path(BASE_DIR) / "frontend" / "transactions" / "TransactionsScreen.tsx").read_text(encoding="utf-8")
    assert "<VirtualRows" in screen and "allOperationsBody" in screen
    assert "this._vt.reveal(txId, cssClass)" in content
    # Ensure obsolete historyBody is not targeted in scrollToAndHighlight
    assert "document.getElementById('historyBody')" not in content

    # 3. Exactly one scrollToAndHighlight method definition
    matches = re.findall(r"^\s*scrollToAndHighlight\s*\(", content, re.MULTILINE)
    assert len(matches) == 1, f"Expected exactly 1 scrollToAndHighlight definition, found {len(matches)}"

    # 4. highlightRow alias present
    alias = re.search(r"\bhighlightRow\([^)]*\)\s*\{([^}]*)}", content)
    assert alias and "this.scrollToAndHighlight(txId, cssClass)" in alias.group(1)


def test_tables_css_row_highlight_keyframes():
    with open(TABLES_CSS, "r", encoding="utf-8") as f:
        content = f.read()

    assert "@keyframes rowHighlightFade" in content
    assert "tr.highlight-flash" in content
    assert "tr.highlight-flash td" in content
    assert "box-shadow: inset" in content


def test_autopilot_css_collapsible_and_themes():
    with open(AUTOPILOT_CSS, "r", encoding="utf-8") as f:
        content = f.read()

    # Collapsible structure
    assert ".ap-collapsible-card" in content
    assert ".ap-collapsible-header" in content
    assert ".ap-collapsible-content" in content
    assert ".ap-summary-pill" in content
    assert ".ap-chevron" in content
    assert ".ap-batch-chevron" in content

    # Themes
    assert "body.theme-titanium-dark .ap-collapsible-card" in content
    assert "body.theme-titanium-light .ap-collapsible-card" in content
    assert "body.theme-classic-light .ap-collapsible-card" in content


def test_autopilot_view_collapsible_methods():
    with open(AUTOPILOT_OVERRIDES, "r", encoding="utf-8") as f:
        content = f.read()

    # HTML structure elements (Cockpit Split Layout & Drawer)
    components = Path(BASE_DIR) / "frontend" / "autopilot"
    shell = (components / "PilotShell.tsx").read_text(encoding="utf-8")
    controls = (components / "PilotStatusControls.tsx").read_text(encoding="utf-8")
    assert '<MasterSwitch ' in shell
    assert 'id="apMasterSwitch" role="switch"' in controls
    assert 'id="apActiveBriquesBadge"' in shell
    counters = (components / "PerformanceCounters.tsx").read_text(encoding="utf-8")
    for counter in ("kpiAccuracy", "kpiHoursSaved", "kpiReconciled", "kpiCommitted"):
        assert counter in counters
    drawer = (components / "AutonomyDrawer.tsx").read_text(encoding="utf-8")
    assert 'id="apSettingsDrawer"' in drawer
    status = (components / "status.ts").read_text(encoding="utf-8")
    assert "openSettingsDrawer()" in status
    assert "toggleMasterSwitch(" in status
    assert "rollbackDecision(" in (components / "feed.ts").read_text(encoding="utf-8")
    assert "openReviewModal(" in content

    # Theme cleanups (no hardcoded rgba(255,255,255,0.05) in reasons)
    assert "ap-reason-badge" in (components / "DecisionSheetHeader.tsx").read_text(encoding="utf-8")


def test_keyframes_have_no_important():
    """Les navigateurs ignorent une déclaration `!important` dans @keyframes : l'animation n'affiche alors rien."""
    for css in Path(BASE_DIR, "static", "css").rglob("*.css"):
        text = css.read_text(encoding="utf-8")
        for match in re.finditer(r"@keyframes\s+([\w-]+)\s*\{", text):
            depth, i = 1, match.end()
            while depth:
                depth += {"{": 1, "}": -1}.get(text[i], 0)
                i += 1
            assert "!important" not in text[match.end():i], f"{css.name}: @keyframes {match.group(1)}"
    assert "@keyframes rowHighlightFade" not in Path(BASE_DIR, "static", "css", "views", "bank_sync.css").read_text(encoding="utf-8")
