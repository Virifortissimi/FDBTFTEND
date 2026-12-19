/**
 * A very small syntax highlighter for the docs code samples.
 * It only knows enough to colour strings, numbers, keys, keywords, flags and comments
 * in the languages the docs use. Output is a list of tokens, rendered as text spans,
 * so no HTML is ever built from the code.
 */
export type CodeLanguage = 'bash' | 'javascript' | 'python' | 'csharp' | 'json' | 'html' | 'http' | 'text';

export type CodeTokenKind = 'plain' | 'string' | 'number' | 'key' | 'keyword' | 'literal' | 'comment' | 'flag' | 'tag' | 'fn';

export interface CodeToken {
    text: string;
    kind: CodeTokenKind;
}

const KEYWORDS: Record<CodeLanguage, readonly string[]> = {
    bash: ['curl'],
    javascript: ['const', 'let', 'await', 'async', 'new', 'return', 'function', 'import', 'from', 'export'],
    python: ['import', 'from', 'as', 'def', 'return', 'with'],
    csharp: ['using', 'var', 'new', 'await', 'async', 'return', 'class', 'public', 'static', 'string'],
    json: [],
    html: [],
    http: ['GET', 'POST', 'HTTP'],
    text: []
};

const LITERALS = new Set(['true', 'false', 'null', 'None', 'True', 'False', 'undefined']);

const STRING = String.raw`"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\x60(?:[^\x60\\]|\\.)*\x60`;
const NUMBER = String.raw`\b\d+(?:\.\d+)?\b`;
const WORD = String.raw`[A-Za-z_][\w]*`;

function patternFor(language: CodeLanguage): RegExp {
    const parts: string[] = [];

    if (language === 'bash' || language === 'python') {
        parts.push(String.raw`(?<comment>(?:^|(?<=\s))#[^\n]*)`);
    } else if (language === 'javascript' || language === 'csharp') {
        parts.push(String.raw`(?<comment>\/\/[^\n]*)`);
    }

    if (language === 'html') {
        parts.push(String.raw`(?<tag><\/?[A-Za-z][\w-]*|\/?>)`);
        parts.push(String.raw`(?<attr>[A-Za-z][\w-]*(?==))`);
    }

    if (language === 'http') {
        parts.push(String.raw`(?<attr>^[A-Za-z][\w-]*(?=:))`);
    }

    if (language === 'bash') {
        parts.push(String.raw`(?<flag>(?<=\s)--?[A-Za-z][\w-]*)`);
    }

    parts.push(`(?<string>${STRING})`);
    parts.push(`(?<number>${NUMBER})`);
    parts.push(`(?<word>${WORD})`);

    return new RegExp(parts.join('|'), 'gm');
}

const PATTERNS = new Map<CodeLanguage, RegExp>();

export function tokenizeCode(code: string, language: CodeLanguage): CodeToken[] {
    if (language === 'text') {
        return [{ text: code, kind: 'plain' }];
    }

    let pattern = PATTERNS.get(language);
    if (!pattern) {
        pattern = patternFor(language);
        PATTERNS.set(language, pattern);
    }

    const tokens: CodeToken[] = [];
    const keywords = KEYWORDS[language];
    let last = 0;

    const push = (text: string, kind: CodeTokenKind) => {
        if (!text) {
            return;
        }
        const previous = tokens[tokens.length - 1];
        if (previous && previous.kind === kind) {
            previous.text += text;
        } else {
            tokens.push({ text, kind });
        }
    };

    for (const match of code.matchAll(pattern)) {
        const index = match.index ?? 0;
        push(code.slice(last, index), 'plain');
        last = index + match[0].length;

        const groups = match.groups ?? {};
        const value = match[0];
        const after = code.slice(last).match(/^\s*(.)/)?.[1];

        if (groups['comment']) {
            push(value, 'comment');
        } else if (groups['tag']) {
            push(value, 'tag');
        } else if (groups['attr']) {
            push(value, 'key');
        } else if (groups['flag']) {
            push(value, 'flag');
        } else if (groups['string']) {
            // A string followed by a colon is an object key: "name": or 'X-API-Key':
            push(value, after === ':' && language !== 'bash' ? 'key' : 'string');
        } else if (groups['number']) {
            push(value, 'number');
        } else if (LITERALS.has(value)) {
            push(value, 'literal');
        } else if (keywords.includes(value)) {
            push(value, 'keyword');
        } else if (after === '(' && language !== 'json') {
            push(value, 'fn');
        } else {
            push(value, 'plain');
        }
    }

    push(code.slice(last), 'plain');
    return tokens;
}
