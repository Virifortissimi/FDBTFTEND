/**
 * A small Markdown reader for chat replies. It parses into a plain tree and builds DOM nodes
 * from it with `createElement` / `createTextNode` only, so model output never reaches
 * `innerHTML`: `<script>`, `onerror=` and the like stay visible text.
 *
 * Supported: paragraphs with line breaks, **bold**, *italic*, `code`, headings (shown as short
 * bold lines), bullet and numbered lists (nested by indent), simple pipe tables, fenced code and
 * links that point at https://foodbot.ng (other links become their label as text).
 *
 * Fenced blocks or paragraphs that hold a leaked tool call (JSON with `recipe_ids`, `tool_calls`
 * and similar keys) are dropped. With `partial` set (a reply still typing), unclosed markers,
 * half-typed block markers and an unclosed JSON fence are held back so the text does not flicker.
 */

export type MdInline =
    | { type: 'text'; text: string }
    | { type: 'strong'; children: MdInline[] }
    | { type: 'em'; children: MdInline[] }
    | { type: 'code'; text: string }
    | { type: 'link'; href: string; children: MdInline[] }
    | { type: 'br' };

export type MdAlign = 'left' | 'center' | 'right' | null;

export type MdBlock =
    | { type: 'paragraph'; children: MdInline[] }
    | { type: 'heading'; children: MdInline[] }
    | { type: 'list'; ordered: boolean; start: number; items: MdBlock[][] }
    | { type: 'table'; align: MdAlign[]; header: MdInline[][]; rows: MdInline[][][] }
    | { type: 'code'; text: string }
    | { type: 'rule' };

export interface ChatMarkdownOptions {
    /** The text is still being typed: hold back markup that is not complete yet. */
    partial?: boolean;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)\s*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const BULLET = /^( *)([-*+])\s+(.*)$/;
const ORDERED = /^( *)(\d{1,9})[.)]\s+(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
/** A block marker typed on its own, before the text that follows it. */
const DANGLING_MARKER = /^\s*(#{1,6}|[-*+]|\d{1,9}[.)]|`{1,2}|~{1,2})\s*$/;
const TOOL_KEYS = new Set([
    'recipe_ids', 'recipeids', 'tool', 'tool_name', 'tool_call', 'tool_calls', 'function', 'function_call',
    'arguments', 'parameters'
]);

export function parseChatMarkdown(source: string, options: ChatMarkdownOptions = {}): MdBlock[] {
    const lines = (source ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
    return parseBlocks(lines, !!options.partial);
}

function indentOf(line: string): number {
    return line.length - line.trimStart().length;
}

function isBlank(line: string | undefined): boolean {
    return line === undefined || line.trim() === '';
}

function listMarker(line: string): { indent: number; ordered: boolean; start: number; text: string } | null {
    const bullet = BULLET.exec(line);
    if (bullet && !RULE.test(line)) {
        return { indent: bullet[1].length, ordered: false, start: 1, text: bullet[3] };
    }

    const ordered = ORDERED.exec(line);
    if (ordered) {
        return { indent: ordered[1].length, ordered: true, start: Number(ordered[2]), text: ordered[3] };
    }

    return null;
}

function startsTable(lines: string[], index: number): boolean {
    const separator = lines[index + 1];
    return lines[index].includes('|') && separator !== undefined
        && separator.includes('|') && separator.includes('-') && TABLE_SEPARATOR.test(separator);
}

/** Starts a block other than a paragraph, so it ends the paragraph before it. */
function startsBlock(lines: string[], index: number): boolean {
    const line = lines[index];
    return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || listMarker(line) !== null || startsTable(lines, index);
}

function parseBlocks(lines: string[], partial: boolean): MdBlock[] {
    const blocks: MdBlock[] = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        if (isBlank(line)) {
            i++;
            continue;
        }

        // A marker typed alone on the last line ("##", "-", "```") is not shown until its text arrives.
        if (partial && i === lines.length - 1 && DANGLING_MARKER.test(line)) {
            break;
        }

        const fence = FENCE.exec(line);
        if (fence) {
            const closer = fence[1];
            const body: string[] = [];
            let j = i + 1;
            let closed = false;
            for (; j < lines.length; j++) {
                const trimmed = lines[j].trim();
                if (/^(`{3,}|~{3,})$/.test(trimmed) && trimmed[0] === closer[0] && trimmed.length >= closer.length) {
                    closed = true;
                    break;
                }
                body.push(lines[j]);
            }

            const text = body.join('\n');
            const language = fence[2].toLowerCase();
            const hidden = looksLikeToolCall(text)
                // Still typing a JSON fence: it may be a leaked tool call, so wait for the close.
                || (!closed && partial && (language === 'json' || /^\s*[[{]?\s*$/.test(text) || /^\s*[[{]/.test(text)));
            if (!hidden && text.trim() !== '') {
                blocks.push({ type: 'code', text });
            }

            i = closed ? j + 1 : j;
            continue;
        }

        const heading = HEADING.exec(line);
        if (heading) {
            blocks.push({ type: 'heading', children: parseInline(heading[2], partial) });
            i++;
            continue;
        }

        if (RULE.test(line)) {
            blocks.push({ type: 'rule' });
            i++;
            continue;
        }

        if (startsTable(lines, i)) {
            const align = splitRow(lines[i + 1]).map(cell => {
                const left = cell.startsWith(':');
                const right = cell.endsWith(':');
                return left && right ? 'center' : right ? 'right' : left ? 'left' : null;
            });
            const header = splitRow(line);
            const width = header.length;
            const rows: MdInline[][][] = [];
            let j = i + 2;
            for (; j < lines.length && !isBlank(lines[j]) && lines[j].includes('|'); j++) {
                const cells = splitRow(lines[j]).slice(0, width);
                while (cells.length < width) {
                    cells.push('');
                }
                rows.push(cells.map(cell => parseInline(cell, partial)));
            }

            blocks.push({
                type: 'table',
                align: header.map((_, index) => (align[index] ?? null) as MdAlign),
                header: header.map(cell => parseInline(cell, partial)),
                rows
            });
            i = j;
            continue;
        }

        const marker = listMarker(line);
        if (marker) {
            const { block, next } = parseList(lines, i, marker.indent, marker.ordered, marker.start, partial);
            blocks.push(block);
            i = next;
            continue;
        }

        // Paragraph: lines up to a blank line or the start of another block.
        const paragraph: string[] = [line.trim()];
        let j = i + 1;
        for (; j < lines.length && !isBlank(lines[j]) && !startsBlock(lines, j); j++) {
            if (partial && j === lines.length - 1 && DANGLING_MARKER.test(lines[j])) {
                break;
            }
            paragraph.push(lines[j].trim());
        }

        // While typing, a last line that may become a table header ("| Meal |") waits for its separator.
        if (partial && j === lines.length && paragraph.length > 0 && paragraph[paragraph.length - 1].startsWith('|')) {
            paragraph.pop();
        }

        const text = paragraph.join('\n');
        // A JSON object still being typed at the end may be a leaked tool call: wait for it to end.
        const pendingJson = partial && j === lines.length && /^\{\s*("|$)/.test(text);
        if (text && !pendingJson && !looksLikeToolCall(text)) {
            blocks.push({ type: 'paragraph', children: parseInline(text, partial) });
        }
        i = j;
    }

    return blocks;
}

function parseList(
    lines: string[], first: number, indent: number, ordered: boolean, start: number, partial: boolean
): { block: MdBlock; next: number } {
    const items: MdBlock[][] = [];
    let i = first;

    while (i < lines.length) {
        const marker = listMarker(lines[i]);
        if (!marker || marker.indent !== indent || marker.ordered !== ordered) {
            break;
        }

        const contentIndent = indent + 2;
        const source: string[] = [marker.text];
        let j = i + 1;
        let sawBlank = false;
        for (; j < lines.length; j++) {
            const line = lines[j];
            if (isBlank(line)) {
                // A blank line stays in the item only when indented content follows it.
                const nextLine = lines.slice(j + 1).find(candidate => !isBlank(candidate));
                if (nextLine === undefined || indentOf(nextLine) < contentIndent) {
                    break;
                }
                sawBlank = true;
                source.push('');
                continue;
            }

            if (indentOf(line) >= contentIndent) {
                source.push(line.slice(Math.min(indentOf(line), contentIndent)));
                continue;
            }

            // An unindented line right after the item text continues it ("lazy" continuation).
            if (!sawBlank && !startsBlock(lines, j)) {
                source.push(line.trim());
                continue;
            }

            break;
        }

        items.push(parseBlocks(source, partial));
        i = j;

        // Blank lines between items keep the same list going.
        let k = i;
        while (k < lines.length && isBlank(lines[k])) {
            k++;
        }
        const nextMarker = k < lines.length ? listMarker(lines[k]) : null;
        if (k > i && nextMarker && nextMarker.indent === indent && nextMarker.ordered === ordered) {
            i = k;
        }
    }

    return { block: { type: 'list', ordered, start, items }, next: i };
}

function splitRow(line: string): string[] {
    let row = line.trim();
    if (row.startsWith('|')) {
        row = row.slice(1);
    }
    if (row.endsWith('|') && !row.endsWith('\\|')) {
        row = row.slice(0, -1);
    }

    const cells: string[] = [];
    let current = '';
    for (let i = 0; i < row.length; i++) {
        if (row[i] === '\\' && row[i + 1] === '|') {
            current += '|';
            i++;
        } else if (row[i] === '|') {
            cells.push(current.trim());
            current = '';
        } else {
            current += row[i];
        }
    }
    cells.push(current.trim());
    return cells;
}

/** True for JSON that reads like a tool call the model leaked into its reply. */
export function looksLikeToolCall(text: string): boolean {
    const trimmed = text.trim();
    if (/^<\/?function[=\s>]/i.test(trimmed)) {
        return true;
    }
    if (!/^[[{]/.test(trimmed)) {
        return false;
    }

    try {
        const value: unknown = JSON.parse(trimmed);
        const objects = Array.isArray(value) ? value : [value];
        return objects.some(item => item !== null && typeof item === 'object' && !Array.isArray(item)
            && Object.keys(item).some(key => TOOL_KEYS.has(key.toLowerCase())));
    } catch {
        // Malformed JSON: still drop it when it names tool fields.
        return /"(recipe_ids|recipeIds|tool_calls?|function_call|arguments)"\s*:/.test(trimmed);
    }
}

// ---------------------------------------------------------------------------------------------
// Inline

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00a0', '#39': '\'' };
const ESCAPABLE = /[\\`*_{}[\]()#+\-.!|>~]/;

function decodeEntities(text: string): string {
    // Decoded into text nodes only, so "&lt;script&gt;" shows as the characters, never as a tag.
    return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, name: string) => ENTITIES[name]);
}

export function parseInline(source: string, partial = false): MdInline[] {
    const out: MdInline[] = [];
    let text = '';
    const flush = () => {
        if (text) {
            const last = out[out.length - 1];
            if (last?.type === 'text') {
                last.text += decodeEntities(text);
            } else {
                out.push({ type: 'text', text: decodeEntities(text) });
            }
            text = '';
        }
    };
    const push = (node: MdInline) => {
        flush();
        out.push(node);
    };

    let i = 0;
    while (i < source.length) {
        const char = source[i];

        if (char === '\\' && i + 1 < source.length && ESCAPABLE.test(source[i + 1])) {
            text += source[i + 1];
            i += 2;
            continue;
        }

        if (char === '\n') {
            push({ type: 'br' });
            i++;
            continue;
        }

        if (char === '`') {
            const run = /^`+/.exec(source.slice(i))![0];
            const close = source.indexOf(run, i + run.length);
            if (close > i) {
                push({ type: 'code', text: source.slice(i + run.length, close).replace(/\n/g, ' ').trim() || ' ' });
                i = close + run.length;
                continue;
            }
            if (partial) {
                // Unclosed while typing: show what follows plainly, without the backtick.
                i += run.length;
                continue;
            }
            text += run;
            i += run.length;
            continue;
        }

        if (char === '*' || char === '_') {
            const parsed = parseEmphasis(source, i, partial);
            if (parsed) {
                if (parsed.node) {
                    push(parsed.node);
                }
                i = parsed.next;
                continue;
            }
        }

        if (char === '[') {
            const link = parseLink(source, i, partial);
            if (link) {
                link.nodes.forEach(push);
                i = link.next;
                continue;
            }
        }

        if (char === 'h' && source.startsWith('https://', i) && (i === 0 || /[\s(]/.test(source[i - 1]))) {
            const url = /^https:\/\/[^\s<>"')\]]+/.exec(source.slice(i))![0].replace(/[.,;:!?]+$/, '');
            const href = safeHref(url);
            if (href) {
                push({ type: 'link', href, children: [{ type: 'text', text: url }] });
            } else {
                text += url;
            }
            i += url.length;
            continue;
        }

        text += char;
        i++;
    }

    flush();
    return out;
}

function parseEmphasis(source: string, start: number, partial: boolean): { node: MdInline | null; next: number } | null {
    const char = source[start];
    let run = 0;
    while (source[start + run] === char) {
        run++;
    }
    const size = Math.min(run, 3);
    const marker = char.repeat(size);
    const after = source[start + size];
    const before = start > 0 ? source[start - 1] : ' ';

    // An opener must touch the text that follows it ("5 * 3" is not emphasis), and "_" does not
    // open inside a word (snake_case).
    if (after === undefined || /\s/.test(after) || (char === '_' && /[\p{L}\p{N}]/u.test(before))) {
        return null;
    }

    const close = findCloser(source, start + size, marker, char);
    if (close < 0) {
        if (partial) {
            // Still typing: drop the opener so the text reads plainly until it is closed.
            return { node: null, next: start + size };
        }
        return null;
    }

    const inner = source.slice(start + size, close);
    const children = parseInline(inner, partial);
    const node: MdInline = size === 1
        ? { type: 'em', children }
        : size === 2
            ? { type: 'strong', children }
            : { type: 'strong', children: [{ type: 'em', children }] };
    return { node, next: close + size };
}

function findCloser(source: string, from: number, marker: string, char: string): number {
    let index = source.indexOf(marker, from);
    while (index >= 0) {
        const before = source[index - 1];
        const after = source[index + marker.length];
        const touchesText = before !== undefined && !/\s/.test(before);
        const notLonger = after !== char && (marker.length > 1 || source[index - 1] !== char);
        const wordBoundary = char !== '_' || after === undefined || !/[\p{L}\p{N}]/u.test(after);
        if (index > from && touchesText && notLonger && wordBoundary) {
            return index;
        }
        index = source.indexOf(marker, index + 1);
    }
    return -1;
}

function parseLink(source: string, start: number, partial: boolean): { nodes: MdInline[]; next: number } | null {
    const labelEnd = source.indexOf('](', start);
    if (labelEnd < 0 || source.slice(start + 1, labelEnd).includes('\n')) {
        return null;
    }
    const urlEnd = source.indexOf(')', labelEnd + 2);
    if (urlEnd < 0) {
        return null;
    }

    const label = parseInline(source.slice(start + 1, labelEnd), partial);
    const href = safeHref(source.slice(labelEnd + 2, urlEnd).trim());
    // Links that are not https on foodbot.ng are shown as their label only.
    return { nodes: href ? [{ type: 'link', href, children: label }] : label, next: urlEnd + 1 };
}

/** Allows only https links to foodbot.ng (or its subdomains), without credentials. */
export function safeHref(raw: string): string | null {
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }

    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || (host !== 'foodbot.ng' && !host.endsWith('.foodbot.ng'))) {
        return null;
    }
    return url.href;
}

// ---------------------------------------------------------------------------------------------
// Output

/** The reply as plain text, for screen readers and copies: no Markdown markers. */
export function chatMarkdownToText(blocks: MdBlock[]): string {
    const inline = (nodes: MdInline[]): string => nodes.map(node => {
        switch (node.type) {
            case 'text':
            case 'code':
                return node.text;
            case 'br':
                return '\n';
            default:
                return inline(node.children);
        }
    }).join('');

    return blocks.map(block => {
        switch (block.type) {
            case 'paragraph':
            case 'heading':
                return inline(block.children);
            case 'code':
                return block.text;
            case 'rule':
                return '';
            case 'list':
                return block.items.map((item, index) =>
                    `${block.ordered ? `${block.start + index}.` : '-'} ${chatMarkdownToText(item)}`).join('\n');
            case 'table':
                return [block.header, ...block.rows].map(row => row.map(inline).join(', ')).join('\n');
        }
    }).filter(Boolean).join('\n\n');
}

/** Builds the reply as DOM nodes. Every piece of model text becomes a text node. */
export function renderChatMarkdown(blocks: MdBlock[], doc: Document): DocumentFragment {
    const fragment = doc.createDocumentFragment();
    const element = (tag: string, className?: string) => {
        const node = doc.createElement(tag);
        if (className) {
            node.className = className;
        }
        return node;
    };

    const appendInline = (parent: Node, nodes: MdInline[]) => {
        for (const node of nodes) {
            switch (node.type) {
                case 'text':
                    parent.appendChild(doc.createTextNode(node.text));
                    break;
                case 'br':
                    parent.appendChild(element('br'));
                    break;
                case 'code': {
                    const code = element('code', 'fb-md-code');
                    code.textContent = node.text;
                    parent.appendChild(code);
                    break;
                }
                case 'strong':
                case 'em': {
                    const wrap = element(node.type);
                    appendInline(wrap, node.children);
                    parent.appendChild(wrap);
                    break;
                }
                case 'link': {
                    const anchor = element('a') as HTMLAnchorElement;
                    // Re-checked here so nothing but a vetted https URL is ever set.
                    const href = safeHref(node.href);
                    if (href) {
                        anchor.setAttribute('href', href);
                        anchor.setAttribute('rel', 'noopener');
                    }
                    appendInline(anchor, node.children);
                    parent.appendChild(anchor);
                    break;
                }
            }
        }
    };

    const appendBlocks = (parent: Node, items: MdBlock[], tight: boolean) => {
        for (const block of items) {
            switch (block.type) {
                case 'paragraph': {
                    if (tight && items.length === 1) {
                        appendInline(parent, block.children);
                        break;
                    }
                    const p = element('p', 'fb-md-p');
                    appendInline(p, block.children);
                    parent.appendChild(p);
                    break;
                }
                case 'heading': {
                    const p = element('p', 'fb-md-heading');
                    appendInline(p, block.children);
                    parent.appendChild(p);
                    break;
                }
                case 'rule':
                    parent.appendChild(element('hr', 'fb-md-rule'));
                    break;
                case 'code': {
                    const pre = element('pre', 'fb-md-pre');
                    const code = element('code');
                    code.textContent = block.text;
                    pre.appendChild(code);
                    parent.appendChild(pre);
                    break;
                }
                case 'list': {
                    const list = element(block.ordered ? 'ol' : 'ul', 'fb-md-list');
                    if (block.ordered && block.start !== 1) {
                        list.setAttribute('start', String(block.start));
                    }
                    for (const item of block.items) {
                        const li = element('li');
                        appendBlocks(li, item, true);
                        list.appendChild(li);
                    }
                    parent.appendChild(list);
                    break;
                }
                case 'table': {
                    const wrap = element('div', 'fb-md-table');
                    const table = element('table');
                    const head = element('thead');
                    const headRow = element('tr');
                    block.header.forEach((cell, index) => {
                        const th = element('th', alignClass(block.align[index]));
                        appendInline(th, cell);
                        headRow.appendChild(th);
                    });
                    head.appendChild(headRow);
                    table.appendChild(head);
                    const body = element('tbody');
                    for (const row of block.rows) {
                        const tr = element('tr');
                        row.forEach((cell, index) => {
                            const td = element('td', alignClass(block.align[index]));
                            appendInline(td, cell);
                            tr.appendChild(td);
                        });
                        body.appendChild(tr);
                    }
                    table.appendChild(body);
                    wrap.appendChild(table);
                    parent.appendChild(wrap);
                    break;
                }
            }
        }
    };

    appendBlocks(fragment, blocks, false);
    return fragment;
}

function alignClass(align: MdAlign): string | undefined {
    return align ? `fb-md-${align}` : undefined;
}
