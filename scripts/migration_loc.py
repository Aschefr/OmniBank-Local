"""Measure nonblank production frontend source lines and refresh the published totals."""
from migration_dashboard import collapse_report_sections, dashboard
from interaction_inventory import SIGNALS, ownership_chart
import argparse
from html import escape
from pathlib import Path
import re
import subprocess
from collections import Counter

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "docs/frontend-migration-report.html"
LOG = ROOT / "MIGRATION_PROGRESS.md"
SPAN = re.compile(r"(<!-- migration-loc:start -->).*?(<!-- migration-loc:end -->)", re.S)


# The release used for all before/after screenshots. Its handwritten frontend was entirely JS.
BASELINE_JS = 55_478
CHART = re.compile(r"(<!-- migration-chart:start -->).*?(<!-- migration-chart:end -->)", re.S)


INVENTORY = re.compile(r"(<!-- migration-handlers:start -->).*?(<!-- migration-handlers:end -->)", re.S)
# Keep the nine-event series comparable with the first React ownership audit.
TRACKED_EVENTS = {'click', 'change', 'input', 'keydown', 'submit', 'mouseover', 'mouseout', 'blur', 'focus'}
ORIGINAL_HANDLER = re.compile(r'''\son([a-z]+)\s*=\s*["']''', re.I)
# A controller can construct an attribute at the beginning of a string, without a leading space.
QUOTED_HANDLER = re.compile(r"""(?<![\w-])on([a-z]+)\s*=\s*["']""", re.I)



# Recount of v1.13.0 with QUOTED_HANDLER and the production scope in measure().
HANDLER_BASELINE_REV = "b6c14402"
HANDLER_BASELINE = 1_071


def handler_chart(current):
    scale = max(HANDLER_BASELINE, current)

    def bar(label, count, color):
        return (f'<div class="size-row"><div class="size-label"><b>{label}</b><span>{count:,}</span></div>'
                f'<div class="size-track" aria-hidden="true"><span class="{color}" '
                f'style="width:{100 * count / scale:.4f}%"></span></div></div>')

    change = current - HANDLER_BASELINE
    direction = "fewer" if change <= 0 else "more"
    return ('<figure class="size-chart" aria-labelledby="handler-chart-title">'
            '<h3 id="handler-chart-title">Quoted handler occurrences</h3>'
            + bar('Before · v1.13.0', HANDLER_BASELINE, 'size-js') + bar('Current', current, 'size-ts')
            + f'<figcaption><strong>{abs(change):,} {direction} occurrences ({abs(change) / HANDLER_BASELINE:.1%})</strong>'
              f' since <code>{HANDLER_BASELINE_REV}</code>. Both bars use the all-event scan.</figcaption></figure>')


def handler_inventory(counts, html, direct):
    direct_count = sum(n for _, n in direct)
    direct_summary = (f"The separate .ts controller scan finds {direct_count} direct event-property assignments "
                      f"in {len(direct)} modules. It checks click, change, input, submit and keydown, including assignments that clear a handler.")
    tracked = sum(old for _, old, _ in counts)
    modules = sum(old > 0 for _, old, _ in counts)
    all_events = sum(total for _, _, total in counts)
    summary = (f"The original nine-event scan finds {tracked} quoted handlers across {modules} production modules. "
               f"Scanning all event names finds {all_events} occurrences in {len(counts)} modules.")
    if not html:
        return summary + " " + direct_summary
    by_area = Counter()
    for name, old, _ in counts:
        by_area[Path(name).parent.name] += old
    areas = ', '.join(f'{escape(area)} ({count})' for area, count in by_area.most_common(3) if count)
    area_summary = f'<p>The largest areas in the original scan are {areas}.</p>' if areas else ''
    rows = ''.join(f'<tr><td><code>{escape(name)}</code></td><td>{old}</td><td>{total}</td></tr>'
                   for name, old, total in sorted(counts, key=lambda item: (-item[2], item[0])))
    direct_rows = ''.join(f'<tr><td><code>{escape(name)}</code></td><td>{n}</td></tr>'
                          for name, n in sorted(direct, key=lambda item: (-item[1], item[0])))
    inventory = (f'<details><summary>Inspect {len(counts)} modules with quoted handlers</summary>'
                 '<table><thead><tr><th>Module</th><th>Original scan</th><th>All event names</th></tr></thead>'
                 '<tbody>' + rows + '</tbody></table></details>') if counts else ''
    return ('<section><h2>Remaining quoted event handlers</h2>' + handler_chart(all_events) + '<p>' + summary + '</p>'
            '<p>This source-text inventory includes matching examples in comments. Controls wired through '
            'DOM listeners require separate inspection. Counts describe source occurrences and cannot '
            'measure the share of the interface rendered by React.</p>'
            + area_summary + inventory + '<h3>Direct event-property assignments</h3><p>' + direct_summary + '</p>'
            '<details><summary>Inspect controller assignments</summary><table><thead><tr><th>Module</th>'
            '<th>Assignments</th></tr></thead><tbody>' + direct_rows + '</tbody></table></details></section>')


def size_chart(ts, js):
    total = ts + js
    scale = max(BASELINE_JS, total)
    change = total - BASELINE_JS

    def row(label, typed, legacy):
        return (f'<div class="size-row"><div class="size-label"><b>{label}</b>'
                f'<span>{typed + legacy:,} LOC</span></div>'
                f'<div class="size-track" aria-hidden="true">'
                f'<span class="size-js" style="width:{100 * legacy / scale:.4f}%"></span>'
                f'<span class="size-ts" style="width:{100 * typed / scale:.4f}%"></span></div>'
                f'<small>{legacy:,} JavaScript · {typed:,} TypeScript ({100 * typed / (typed + legacy):.2f}%)</small></div>')

    direction = "fewer" if change < 0 else "more"
    delta = (f'{abs(change):,} {direction} lines ({abs(change) / BASELINE_JS:.2%})'
             if change else 'No change in total lines')
    return ('<figure class="size-chart" aria-labelledby="size-title"><h2 id="size-title">Production frontend size</h2>'
            + row('Before · v1.13.0', 0, BASELINE_JS) + row('Current', ts, js)
            + f'<figcaption><strong>{delta}</strong> since baseline <code>b6c14402</code>. '
              'Both bars use the same scale. Blue-grey shows JavaScript and teal shows TypeScript.</figcaption></figure>')


# Count literal native listener registrations outside JSX in both revisions.
CORE_EVENTS = {"click", "change", "input", "submit", "keydown"}
UI_EVENTS = CORE_EVENTS | set("""
    dblclick contextmenu beforeinput keyup keypress focus blur focusin focusout
    pointerdown pointerup pointermove pointerenter pointerleave pointerover pointerout pointercancel
    mousedown mouseup mousemove mouseover mouseout mouseenter mouseleave wheel scroll
    touchstart touchmove touchend touchcancel dragstart dragenter dragover dragleave drop dragend
    paste cut copy reset compositionstart compositionend
""".split())
BASELINE_UI_LISTENERS = 126  # v1.13.0, same event set and production scope
LISTENER = re.compile(r"""\.addEventListener\(\s*['"]([^'"]+)['"]""")
UI_CHART = re.compile(r"(<!-- migration-ui:start -->).*?(<!-- migration-ui:end -->)", re.S)


def listener_chart(listeners):
    def row(label, initial, events):
        remaining = sum(count for (_, event), count in listeners.items() if event in events)
        files = {name for name, event in listeners if event in events}
        change = (initial - remaining) / initial
        return (f'<div class="size-row"><div class="size-label"><b>{label}</b>'
                f'<span>{initial} → {remaining} registrations</span></div>'
                f'<div class="size-track" aria-hidden="true"><span class="size-ts" style="width:{max(0, change):.4%}"></span>'
                f'<span class="size-js" style="flex:1"></span></div>'
                f'<small>{change:.1%} net reduction since v1.13.0 · {remaining} remaining in {len(files)} files</small></div>')

    rows = "".join(f'<tr><td><code>{escape(name)}</code></td><td>{count}</td></tr>'
                   for name, count in listener_files(listeners).most_common())
    return ('<figure class="size-chart" aria-labelledby="ui-progress-title"><h2 id="ui-progress-title">'
            'Interactive UI migration to React</h2><p>Each full bar represents the number of native listener '
            'registrations in v1.13.0. Teal shows the net reduction and blue-grey shows the remaining count.</p>'
            + row("Interaction and scroll events", BASELINE_UI_LISTENERS, UI_EVENTS)
            + row("Click, change, input, submit and keydown (subset)", 90, CORE_EVENTS)
            + '<figcaption>A source registration can serve many controls. These percentages measure changes in '
              'listener counts. React hooks in .ts can own interactions. The interaction register measures ownership.</figcaption>'
              '<details><summary>Counting rules and current files</summary><p>Both revisions use the same literal '
              'addEventListener scan in handwritten non-JSX production modules under frontend and static/js. '
              'It excludes generated bundles, vendors, stories and tests. Comments can match. Dynamic event names, '
              'imperative code inside TSX, handler assignments and generated interactive markup need separate inspection. '
              'The broader series includes these event names.</p><p><code>'
            + ", ".join(sorted(UI_EVENTS)) + '</code></p><table><thead><tr><th>Current module</th><th>Registrations</th></tr>'
              '</thead><tbody>' + rows + '</tbody></table></details></figure>')


def listener_files(listeners):
    by_file = Counter()
    for (name, _), count in listeners.items():
        by_file[name] += count
    return by_file


def measure():
    ts = js = 0
    handlers = []
    direct = []
    listeners = Counter()
    candidates = []
    sources = subprocess.check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", "frontend", "static/js"],
        cwd=ROOT,
    )
    for name in sorted(set(sources.decode("utf-8").split("\0"))):
        path = ROOT / name
        if not path.is_file():
            continue
        if (".stories." in name or ".test." in name or ".spec." in name
                or name.endswith((".d.ts", ".d.mts", ".d.cts")) or name == "frontend/vite.config.mts"
                or {"vendor", "node_modules"}.intersection(Path(name).parts)
                or name.startswith("static/js/react/")):
            continue
        if path.suffix in {".ts", ".tsx", ".mts", ".cts"}:
            language = "ts"
        elif path.suffix in {".js", ".jsx", ".mjs", ".cjs"}:
            language = "js"
        else:
            continue
        source = path.read_text(encoding="utf-8-sig")
        hits = [len(pattern.findall(source)) for pattern in SIGNALS.values()]
        if any(hits):
            candidates.append((name, hits))
        if path.suffix not in {".tsx", ".jsx"}:
            listeners.update((name, event) for event in LISTENER.findall(source) if event in UI_EVENTS)
        if path.suffix == ".ts":
            assignments = len(re.findall(r"\.on(?:click|change|input|submit|keydown)\s*=(?!=)", source))
            if assignments:
                direct.append((name, assignments))
        events = QUOTED_HANDLER.findall(source)
        original = ORIGINAL_HANDLER.findall(source)
        if events:
            handlers.append((name, sum(event.lower() in TRACKED_EVENTS for event in original), len(events)))
        count = sum(bool(line.strip()) for line in source.splitlines())
        if language == "ts":
            ts += count
        else:
            js += count
    return ts, js, handlers, direct, listeners, candidates


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--update", action="store_true", help="Update the LOC measurement in both reports")
    mode.add_argument("--check", action="store_true", help="Fail if either report contains a stale measurement")
    args = parser.parse_args()
    ts, js, handlers, direct, listeners, candidates = measure()
    total = ts + js
    gap = js
    summary = (f"{100 * ts / total:.2f}% of production frontend lines are TypeScript "
               f"({ts:,} TS/TSX and {js:,} JavaScript). The target is 100% by LOC. "
               + (f"At the current total of {total:,} nonblank lines, {gap:,} more lines would need to move to TypeScript."
                  if gap else f"The target has been reached across {total:,} nonblank lines."))
    print(summary)
    print(handler_inventory(handlers, False, direct))
    if args.check and js:
        parser.exit(1, f"Handwritten production JavaScript LOC: {js:,}. The migration target is 100% TypeScript.\n")
    if args.check and direct:
        details = ", ".join(f"{name} ({count})" for name, count in direct)
        parser.exit(1, f"Direct event-property assignments in production TypeScript controllers: {details}\n")
    if args.check:
        html_paths = subprocess.check_output(["git", "ls-files", "-z", "--", "static/*.html"], cwd=ROOT)
        quoted = [(name, count) for name, _, count in handlers]
        for name in filter(None, html_paths.decode("utf-8").split("\0")):
            count = len(QUOTED_HANDLER.findall((ROOT / name).read_text(encoding="utf-8-sig")))
            if count:
                quoted.append((name, count))
        if quoted:
            details = ", ".join(f"{name} ({count})" for name, count in quoted)
            parser.exit(1, f"Quoted event handlers in production frontend sources: {details}\n")
    if not (args.update or args.check):
        return
    for path in (HTML, LOG):
        old = path.read_text(encoding="utf-8")
        if len(SPAN.findall(old)) != 1:
            parser.error(f"Expected one LOC summary in {path.name}")
        new = SPAN.sub(lambda m: m[1] + summary + m[2], old)
        if len(INVENTORY.findall(new)) != 1:
            parser.error(f"Expected one handler inventory in {path.name}")
        new = INVENTORY.sub(lambda m: m[1] + handler_inventory(handlers, path == HTML, direct) + m[2], new)
        if path == HTML:
            ownership = re.compile(r"(<!-- migration-ownership:start -->).*?(<!-- migration-ownership:end -->)", re.S)
            if len(ownership.findall(new)) != 1:
                parser.error("Expected one verified interaction chart in the HTML report")
            new = ownership.sub(lambda m: m[1] + ownership_chart(ROOT, candidates) + m[2], new)
            if len(UI_CHART.findall(new)) != 1:
                parser.error("Expected one interactive UI migration chart in the HTML report")
            new = UI_CHART.sub(lambda m: m[1] + listener_chart(listeners) + m[2], new)
            if len(CHART.findall(new)) != 1:
                parser.error("Expected one codebase size chart in the HTML report")
            new = CHART.sub(lambda m: m[1] + size_chart(ts, js) + m[2], new)
            dashboard_block = re.compile(r"(<!-- migration-dashboard:start -->).*?(<!-- migration-dashboard:end -->)", re.S)
            if len(dashboard_block.findall(new)) != 1:
                parser.error("Expected one dashboard at the start of the HTML report")
            overview = dashboard(ROOT, new, ts, js, sum(n for _, _, n in handlers), HANDLER_BASELINE,
                                 sum(count for (_, event), count in listeners.items() if event in UI_EVENTS), BASELINE_UI_LISTENERS)
            new = dashboard_block.sub(lambda m: m[1] + overview + m[2], new)
            new = collapse_report_sections(new)
        if new != old:
            if args.check:
                parser.exit(1, f"Stale frontend measurements in {path.name}. Run python scripts/migration_loc.py --update.\n")
            path.write_text(new, encoding="utf-8")


if __name__ == "__main__":
    main()
