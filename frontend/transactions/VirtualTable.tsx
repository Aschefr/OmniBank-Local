import { Fragment, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';

interface TableOptions<T> {
    tbodyId: string;
    scrollContainerSelector?: string;
    rowHeight?: number;
    bufferRows?: number;
    colCount?: number;
    empty: string;
    render(row: T, anchor?: string): ReactNode;
}
interface ScrollTarget { scrollToIndex?: number; anchors?: Record<number, string> }
type HighlightStyle = 'timeline' | 'highlight-flash' | 'overdraft-flash';

export class VirtualTable<T extends { id: number }> {
    private readonly root: Root;
    private anchors: Record<number,string> = {};
    private error?: string;
    private readonly body: HTMLTableSectionElement;
    private readonly scroller: HTMLElement;
    private readonly media = matchMedia('(max-width: 1024px)');
    private rows: T[] = [];
    private height: number;
    private first = -1;
    private last = -1;
    private frame = 0;
    private targetFrame = 0;
    private measured = false;
    private highlight?: { id: string; style: HighlightStyle };
    private highlightTimer = 0;

    constructor(private readonly options: TableOptions<T>) {
        const body = document.getElementById(options.tbodyId);
        const scroller = body?.closest(options.scrollContainerSelector ?? '.app-main');
        if (!(body instanceof HTMLTableSectionElement) || !(scroller instanceof HTMLElement)) {
            throw new Error('Table ou zone de défilement introuvable');
        }
        this.body = body;
        this.root = createRoot(body);
        this.scroller = scroller;
        this.height = options.rowHeight ?? 38;
        scroller.addEventListener('scroll', this.onScroll, {passive:true});
        window.addEventListener('resize', this.refresh);
    }

    setData(rows: T[], target: ScrollTarget = {}) {
        this.rows = rows;
        this.error = undefined;
        this.anchors = target.anchors ?? {};
        cancelAnimationFrame(this.targetFrame);
        this.refresh();
        const index = target.scrollToIndex;
        if (index == null || index < 0 || index >= rows.length) return;
        if (this.media.matches) {
            const id = rows[index].id;
            this.targetFrame = requestAnimationFrame(() => this.body.querySelector('tr[data-id="' + id + '"]')?.scrollIntoView({block:'center'}));
        } else this.scrollToIndex(index);
    }
    setError(message: string) {
        this.rows = [];
        this.error = message;
        this.refresh();
    }

    refresh = () => {
        this.measured = false;
        this.first = -1;
        this.render(true);
    };

    reveal(id: number | string, style: HighlightStyle) {
        const key = String(id);
        const index = this.rows.findIndex(row => String(row.id) === key);
        if (index < 0) return false;
        this.clearHighlight();
        this.highlight = {id:key, style};
        if (!this.media.matches) this.scrollToIndex(index);
        this.applyHighlight();
        const row = this.body.querySelector<HTMLTableRowElement>('tr[data-id="' + CSS.escape(key) + '"]');
        row?.scrollIntoView({block:'center', behavior:this.media.matches ? 'auto' : 'smooth'});
        this.highlightTimer = window.setTimeout(() => this.clearHighlight(), style === 'timeline' ? 3100 : 4300);
        return true;
    }

    destroy() {
        this.scroller.removeEventListener('scroll', this.onScroll);
        window.removeEventListener('resize', this.refresh);
        cancelAnimationFrame(this.frame);
        cancelAnimationFrame(this.targetFrame);
        this.clearHighlight();
        this.root.unmount();
    }

    private clearHighlight() {
        clearTimeout(this.highlightTimer);
        if (this.highlight) this.body.querySelector('.vt-highlight')?.classList.remove('vt-highlight', this.highlight.style);
        this.highlight = undefined;
    }
    private applyHighlight() {
        if (!this.highlight) return;
        const {id,style} = this.highlight;
        this.body.querySelector('tr[data-id="' + CSS.escape(id) + '"]')?.classList.add('vt-highlight', style);
    }

    private onScroll = () => {
        if (this.frame || this.media.matches || !this.rows.length) return;
        this.frame = requestAnimationFrame(() => { this.frame = 0; this.render(false); });
    };
    private scrollToIndex(index: number) {
        const top = this.body.getBoundingClientRect().top - this.scroller.getBoundingClientRect().top + this.scroller.scrollTop;
        this.scroller.scrollTop = Math.max(0, top + (index + .5) * this.height - this.scroller.clientHeight / 2);
        this.render(true);
    }
    private spacer(height: number) {
        return height > 0 ? <tr className="vt-spacer" aria-hidden="true"><td colSpan={this.options.colCount ?? 15}
            style={{height,padding:0,border:'none'}}/></tr> : null;
    }
    private render(force: boolean) {
        const count = this.rows.length;
        if (!count) {
            flushSync(() => this.root.render(<tr><td className={this.error ? 'row-marker' : undefined}/>
                <td colSpan={this.error ? 15 : 13} style={{textAlign:'center', padding:this.error ? 25 : 20, color:'var(--text-muted)', fontStyle:this.error ? 'italic' : undefined}}>
                    {this.error ? '⚠️ ' + this.error : this.options.empty}</td></tr>));
            return;
        }
        let start = 0;
        let end = count;
        if (!this.media.matches) {
            const offset = this.scroller.getBoundingClientRect().top - this.body.getBoundingClientRect().top;
            const buffer = this.options.bufferRows ?? 20;
            start = Math.min(count, Math.max(0, Math.floor(offset / this.height) - buffer));
            end = Math.min(count, Math.max(start, Math.ceil((offset + this.scroller.clientHeight) / this.height) + buffer + 1));
        }
        if (!force && start === this.first && end === this.last) return;
        this.first = start;
        this.last = end;
        flushSync(() => this.root.render(<>{this.spacer(start * this.height)}
            {this.rows.slice(start, end).map(row => <Fragment key={row.id}>{this.options.render(row, this.anchors[row.id])}</Fragment>)}
            {this.spacer((count-end) * this.height)}</>));
        this.applyHighlight();
        if (this.measured || this.media.matches) return;
        const row = this.body.querySelector<HTMLTableRowElement>('tr:not(.vt-spacer)');
        if (!row?.offsetHeight) return;
        this.measured = true;
        if (Math.abs(row.offsetHeight - this.height) > 2) {
            this.height = row.offsetHeight;
            this.render(true);
        }
    }
}
