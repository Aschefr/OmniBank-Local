"""Render the manually reviewed interaction register and surface additional source review candidates."""
from collections import Counter, defaultdict
from migration_dashboard import STATUSES, SURFACES
import csv
from html import escape
from pathlib import Path
import re

REGISTER = 'docs/frontend-interactions.tsv'
SIGNALS = {
    'JSX event props': re.compile(r'\bon[A-Z]\w*\s*=\s*\{'),
    'DOM event properties': re.compile(r'\.on[a-z]+\s*=(?!=)'),
    'Native listeners': re.compile(r'\.addEventListener\s*\('),
    'Target lookup and pointer capture': re.compile(r'\.(?:closest|(?:set|release)PointerCapture)\s*\('),
    'Generated HTML': re.compile(r'\.(?:innerHTML|outerHTML)\s*=(?!=)|\.insertAdjacentHTML\s*\(|\b(?:dangerouslySetInnerHTML\s*=|(?:renderToStaticMarkup|parseFromString)\s*\()'),
    'DOM writes': re.compile(r'\.classList\.(?:add|remove|toggle|replace)\(|\.style\.\w+\s*=(?!=)|\.(?:textContent|hidden|disabled|checked|value)\s*=(?!=)|\.(?:replaceChildren|setAttribute|appendChild)\('),
}


def ownership_chart(root, candidates):
    with (root / REGISTER).open(encoding='utf8', newline='') as stream:
        rows = list(csv.DictReader(stream, delimiter='\t'))
    routes = set(re.findall(r"'([a-z_]+)'", (root / 'frontend/router.ts').read_text(encoding='utf8').split('const views = [')[1].split('] as const')[0])) | {'shared'}
    covered = set()
    seen = set()
    details = defaultdict(list)
    statuses = dict(STATUSES)
    for row in rows:
        route, action, owner, status, evidence, lifecycle = (row[key] for key in
            ('routes','interaction','owner','status','evidence','native lifecycle'))
        key = (route, action)
        if key in seen or not (root / owner).is_file() or status not in statuses:
            raise ValueError(f'Invalid interaction inventory entry {key!r} ({owner}, {status})')
        seen.add(key)
        covered.update(route.split(','))
        if status in {'verified', 'verified-component'} and (not owner.endswith('.tsx') or not evidence):
            raise ValueError(f'Missing verified React owner or evidence for {key!r}')
        if status == 'verified-component' and not lifecycle:
            raise ValueError(f'Missing component lifecycle and reachability evidence for {key!r}')
        if status == 'native' and (not evidence or not lifecycle):
            raise ValueError(f'Missing native cleanup or verification for {key!r}')
        if evidence:
            source, symbol = evidence.split('#')
            if source.startswith('e2e/') and source.endswith('.spec.js'):
                declaration = r"test\(\s*['\"`]"
            elif source.startswith('scripts/') and source.endswith('.cjs'):
                declaration = r'async function '
            else:
                declaration = r'export const '
            if not re.search(r'\b' + declaration + re.escape(symbol) + r'\b', (root / source).read_text(encoding='utf8')):
                raise ValueError(f'Missing verification case for {key!r}')
            proof = f'<a href="../{escape(source)}">{escape(Path(source).name)} · {escape(symbol)}</a>'
        else:
            proof = 'Verification pending'
        html_row = (f'<tr><td>{escape(route.replace(",", ", "))}</td><td>{escape(action)}</td>'
                       f'<td><a href="../{escape(owner)}">{escape(owner)}</a></td><td>{statuses[status]}</td>'
                       f'<td>{proof}</td><td>{escape(lifecycle)}</td></tr>')
        for surface in route.split(','):
            details[surface].append(html_row)
    if covered != routes:
        raise ValueError(f'Interaction inventory and router differ by {covered ^ routes}')
    counts = Counter(row['status'] for row in rows)
    total = len(rows)
    pct = counts['verified'] / total
    component_pct = counts['verified-component'] / total
    backlog = ''.join(f'<tr><td><a href="../{escape(name)}">{escape(name)}</a></td>'
                      + ''.join(f'<td>{n}</td>' for n in hits) + '</tr>' for name, hits in candidates)
    return ('<figure class="size-chart" aria-labelledby="ownership-title"><h2 id="ownership-title">Reachable React-owned interactions verified</h2>'
            f'<div class="size-label"><b>{counts["verified"]} of {total} inventoried actions</b><span>{pct:.1%}</span></div>'
            f'<div class="size-track" role="progressbar" aria-labelledby="ownership-title" aria-valuemin="0" '
            f'aria-valuenow="{counts["verified"]}" aria-valuemax="{total}" '
            f'aria-valuetext="{counts["verified"]} of {total} interactions verified">'
            f'<span class="size-ts" style="width:{pct:.4%}"></span>'
            f'<span class="dash-verified-component" style="width:{component_pct:.4%}"></span><span class="size-js" style="flex:1"></span></div>'
            f'<p>{counts["verified-component"]} dormant React controls have passing direct component tests and no production entry. '
            f'{counts["native"]} tested native actions are documented in the register. '
            f'{counts["controller"]} actions have controller owners and {counts["review"]} await ownership and evidence review.</p>'
            '<figcaption>The register covers all 14 routes and shared UI. Each row records an interaction or a directly tested component control. Shared controls count once. '
            'The numerator counts reachable React actions with a reviewed owner and a passing test. The denominator includes dormant controls.</figcaption>'
            + ''.join(f'<details><summary>{escape(SURFACES.get(route,route))} · {len(records)} interactions</summary>'
                      f'<div class="scroll" id="route-evidence-{route}" tabindex="-1"><table><caption>{escape(SURFACES.get(route,route))} interaction owners and verification evidence</caption><thead><tr>'
                      '<th>Route or surface</th><th>User action</th><th>Owner or entry point</th><th>Status</th><th>Test evidence</th><th>Native integration</th>'
                      '</tr></thead><tbody>' + ''.join(records) + '</tbody></table></div></details>'
                      for route,records in sorted(details.items()))
            + f'<details><summary>Source discovery across {len(candidates)} production modules with review signals</summary>'
            '<p>Text matches in TS and TSX flag places to inspect, including delegated listeners and DOM updates. '
            'Several matches can implement one action, and a single handler can dispatch many actions. File counts are excluded from the ownership bar.</p>'
            '<div class="scroll"><table><thead><tr><th>Module</th>' + ''.join(f'<th>{key}</th>' for key in SIGNALS)
            + '</tr></thead><tbody>' + backlog + '</tbody></table></div></details></figure>')
