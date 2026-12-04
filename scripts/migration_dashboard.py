"""Build the report's linked overview from the same measurements as its detail charts."""
from collections import Counter
import csv
from html import escape, unescape
from html.parser import HTMLParser
from itertools import accumulate
import re


SURFACES = {
    'overview': 'Cockpit', 'dashboard': 'Journal', 'all_operations': 'All operations',
    'analytics': 'Analytics', 'budgets': 'Budgets', 'accounts': 'Accounts',
    'bank_sync': 'Bank sync', 'autopilot': 'Auto-Pilot', 'recurrences': 'Recurrences',
    'categories': 'Categories', 'simulator': 'Simulator',
    'chat': 'Assistant', 'history': 'History', 'config': 'Settings', 'shared': 'Shared UI',
}
STATUSES = [('verified', 'Reachable React verified'), ('verified-component', 'Dormant React component tested'),
            ('native', 'Native verified'),
            ('controller', 'Controller-owned'), ('review', 'Awaiting review')]


def dashboard(root, report, ts, js, quoted, handler_baseline, listeners, listener_baseline):
    with (root / 'docs/frontend-interactions.tsv').open(encoding='utf8', newline='') as stream:
        rows = list(csv.DictReader(stream, delimiter='\t'))
    counts = Counter(row['status'] for row in rows)
    total = len(rows)
    surface_counts = {}
    for row in rows:
        for route in row['routes'].split(','):
            surface_counts.setdefault(route, Counter())[row['status']] += 1

    def track(parts):
        return '<span class="dash-track" aria-hidden="true">' + ''.join(
            f'<i class="dash-{kind}" style="width:{max(0,min(100,fraction*100)):.4f}%"></i>'
            for kind, fraction in parts) + '</span>'

    def metric(title, value, fraction, note, target):
        return (f'<a class="dash-card" href="#{target}"><span>{title}</span><strong>{value}</strong>'
                + track([('verified', fraction)]) + f'<small>{note}</small></a>')

    legend = ''.join(f'<span><i class="dash-{key}"></i>{name} <b>{counts[key]}</b></span>' for key,name in STATUSES)
    ownership = (f'<a class="dash-ownership" href="#ownership-title"><span>Reachable React-owned interactions verified</span>'
                 f'<strong>{counts["verified"]:,} / {total:,} <small>{counts["verified"]/total:.1%}</small></strong>'
                 + track([(key, counts[key]/total) for key,_ in STATUSES]) + '</a>')
    cards = (metric('Production TypeScript', f'{ts/(ts+js):.1%}', ts/(ts+js), f'{ts:,} of {ts+js:,} source lines', 'size-title')
             + metric('Quoted event handlers', f'{quoted:,} remaining', (handler_baseline-quoted)/handler_baseline,
                      f'{handler_baseline:,} at baseline', 'handler-chart-title')
             + metric('Native UI listeners outside TSX', f'{listeners:,} registrations',
                      (listener_baseline-listeners)/listener_baseline, f'{listener_baseline} registrations at baseline', 'ui-progress-title'))
    route_bars = []
    for route,data in surface_counts.items():
        n = sum(data.values())
        route_bars.append((SURFACES.get(route, route), f'<a class="dash-route" href="#route-evidence-{route}">'
                           f'<span>{escape(SURFACES.get(route,route))}</span><b>{data["verified"]} / {n}</b>'
                           + track([(key,data[key]/n) for key,_ in STATUSES]) + '</a>'))
    galleries = re.findall(r"""<section\b[^>]*?\bid=["']([^"']+)["'][^>]*>\s*<h2[^>]*>([^<]+)</h2>""", report)
    links = ''.join(f'<li><a href="#{escape(target)}">{escape(unescape(label))}</a></li>' for target,label in galleries)
    return ('<div class="migration-dashboard" aria-label="Migration dashboard">' + ownership
            + '<div class="dash-legend">' + legend + '</div>'
            + '<p class="note">The main count includes reachable React actions. The inventory total includes dormant controls. '
            'The purple segment shows React components with passing direct tests and no production entry. '
            'Route counts use the same definition.</p><div class="dash-metrics">' + cards + '</div>'
            + '<details><summary>Test results and screenshot comparisons</summary><ul class="dash-links">'
            + links + '</ul><p>GitHub Actions · <a href="https://github.com/holblin/OmniBank-Local/actions?query=branch%3Amain">Main</a>'
            + ' · <a href="https://github.com/holblin/OmniBank-Local/actions?query=branch%3At3%2Fmigrate-vite-react-typescript">Migration branch</a></p></details>'
            + '<h2>Interaction coverage by route</h2><div class="dash-routes">'
            + ''.join(bar for _,bar in sorted(route_bars)) + '</div>'
            + '<p class="note">Select a route for its owners and tests. Cross-route actions appear on each affected route and count once in the overall total.</p>'
            + '</div>')


class _ReportSections(HTMLParser):
    """Find headed sections while preserving the original markup and measurement markers."""
    void = {'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'}

    def __init__(self, source):
        super().__init__()
        self.lines = [0, *accumulate(map(len,source.splitlines(keepends=True)))]
        self.stack = []
        self.edits = []
        self.source = source
        self.pending = None

    def source_offset(self):
        line,column = self.getpos()
        return self.lines[line-1]+column

    def handle_starttag(self, tag, attrs):
        if tag in self.void:
            return
        attrs = dict(attrs)
        classes = attrs.get('class','').split()
        if tag in ('section','figure') and self.pending is None:
            parents = {kind for _,kind in self.stack}
            if 'library' in parents and not parents.intersection({'chapter','section','figure'}):
                self.pending = {'start':self.source_offset(),'depth':len(self.stack),'heading':[]}
        kind = 'library' if 'report-library' in classes else 'chapter' if 'report-chapter' in classes else tag
        self.stack.append((tag,kind))

    def handle_data(self, data):
        if self.pending is None or self.pending.get('complete'):
            return
        if any(tag in ('h2','h3') for tag,_ in self.stack[self.pending['depth']:]):
            self.pending['heading'].append(data)

    def handle_endtag(self, tag):
        if not self.stack or self.stack[-1][0] != tag:
            return
        self.stack.pop()
        item = self.pending
        if item is None:
            return
        if tag in ('h2','h3') and item['heading']:
            item['complete'] = True
        if len(self.stack) == item['depth']:
            title = ' '.join(''.join(item['heading']).split())
            if title:
                self.edits.append((item['start'],f'<details class="report-chapter"><summary>{escape(title)}</summary>'))
                self.edits.append((self.source.index('>',self.source_offset())+1,'</details>'))
            self.pending = None


def collapse_report_sections(source):
    parser = _ReportSections(source)
    parser.feed(source)
    chunks = []
    cursor = 0
    for offset,markup in parser.edits:
        chunks.extend((source[cursor:offset],markup))
        cursor = offset
    return ''.join(chunks)+source[cursor:]
