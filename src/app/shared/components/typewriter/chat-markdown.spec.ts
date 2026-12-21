import { chatMarkdownToText, looksLikeToolCall, parseChatMarkdown, renderChatMarkdown, safeHref } from './chat-markdown';

/** Renders Markdown into a detached element, the way the typewriter does. */
function render(source: string, partial = false): HTMLElement {
    const host = document.createElement('div');
    host.appendChild(renderChatMarkdown(parseChatMarkdown(source, { partial }), document));
    return host;
}

describe('chat markdown: blocks', () => {
    it('renders paragraphs, line breaks, bold, italic and inline code', () => {
        const host = render('Hello **Ada** and *friends*.\nUse `ofada` rice.\n\nSecond paragraph.');
        const paragraphs = host.querySelectorAll('p.fb-md-p');
        expect(paragraphs.length).toBe(2);
        expect(host.querySelector('strong')?.textContent).toBe('Ada');
        expect(host.querySelector('em')?.textContent).toBe('friends');
        expect(host.querySelector('code')?.textContent).toBe('ofada');
        expect(paragraphs[0].querySelectorAll('br').length).toBe(1);
        expect(paragraphs[1].textContent).toBe('Second paragraph.');
    });

    it('shows headings as small bold lines, not h-tags', () => {
        const host = render('### Ingredients\n- rice');
        expect(host.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
        expect(host.querySelector('p.fb-md-heading')?.textContent).toBe('Ingredients');
    });

    it('renders bullet, numbered and nested lists', () => {
        const host = render('- rice\n- **tomato**\n  - plum\n  - cherry\n\n3. Wash\n4. Boil');
        const bullets = host.querySelector('ul.fb-md-list')!;
        expect(bullets.children.length).toBe(2);
        expect(bullets.querySelector('li strong')?.textContent).toBe('tomato');
        expect(bullets.querySelectorAll(':scope ul li').length).toBe(2);
        const numbered = host.querySelector('ol')!;
        expect(numbered.getAttribute('start')).toBe('3');
        expect(Array.from(numbered.children).map(li => li.textContent)).toEqual(['Wash', 'Boil']);
    });

    it('renders a table inside a scrollable wrapper with alignment', () => {
        const host = render('| Meal | kcal |\n|:--|--:|\n| Jollof | 520 |\n| Moi moi | 310 | extra |\n| Short |');
        const wrap = host.querySelector('.fb-md-table')!;
        expect(wrap).not.toBeNull();
        expect(Array.from(wrap.querySelectorAll('th')).map(th => th.textContent)).toEqual(['Meal', 'kcal']);
        const rows = wrap.querySelectorAll('tbody tr');
        expect(rows.length).toBe(3);
        // Rows are trimmed or padded to the header width.
        expect(rows[1].children.length).toBe(2);
        expect(rows[2].children.length).toBe(2);
        expect(wrap.querySelector('td.fb-md-right')?.textContent).toBe('520');
        expect(wrap.querySelector('th.fb-md-left')?.textContent).toBe('Meal');
    });

    it('keeps ordinary code blocks and drops leaked tool-call JSON', () => {
        const leaked = 'Here are two picks.\n\n```json\n{"reason": "high protein", "recipe_ids": ["a1", "b2"]}\n```';
        const host = render(leaked);
        expect(host.querySelector('pre')).toBeNull();
        expect(host.textContent).toBe('Here are two picks.');

        const code = render('```\nboil 10 min\n```');
        expect(code.querySelector('pre code')?.textContent).toBe('boil 10 min');
    });

    it('drops bare tool-call JSON paragraphs and function tags', () => {
        expect(render('{"tool_calls": [{"name": "search_recipes"}]}').textContent).toBe('');
        expect(render('<function=present_recipes>{"recipe_ids":[1]}</function>').textContent).toBe('');
        expect(looksLikeToolCall('{"recipe_ids": [1, 2]')).toBeTrue();
        expect(looksLikeToolCall('{"calories": 520}')).toBeFalse();
        expect(looksLikeToolCall('Just text')).toBeFalse();
    });

    it('leaves plain arithmetic and snake_case alone', () => {
        const host = render('5 * 3 = 15 and my_recipe_name stays');
        expect(host.querySelector('em, strong')).toBeNull();
        expect(host.textContent).toBe('5 * 3 = 15 and my_recipe_name stays');
    });

    it('renders a horizontal rule', () => {
        expect(render('one\n\n---\n\ntwo').querySelector('hr.fb-md-rule')).not.toBeNull();
    });
});

describe('chat markdown: safety', () => {
    it('shows script tags and event handlers as text, never as elements', () => {
        const host = render('<script>alert(1)</script> <img src=x onerror="alert(2)"> **<b onclick=x>hi</b>**');
        expect(host.querySelector('script, img, b')).toBeNull();
        expect(host.querySelectorAll('[onerror], [onclick]').length).toBe(0);
        expect(host.textContent).toContain('<script>alert(1)</script>');
        expect(host.textContent).toContain('<img src=x onerror="alert(2)">');
    });

    it('decodes entities into text only', () => {
        const host = render('Salt &amp; pepper &lt;img src=x onerror=alert(1)&gt; &#x3C;script&#x3E;');
        expect(host.querySelector('img, script')).toBeNull();
        expect(host.textContent).toBe('Salt & pepper <img src=x onerror=alert(1)> &#x3C;script&#x3E;');
    });

    it('only links https foodbot.ng; other links become their label', () => {
        const host = render(
            '[plan](https://foodbot.ng/meal-planner) [docs](https://docs.foodbot.ng/x) '
            + '[bad](javascript:alert(1)) [js2](JaVaScRiPt:alert(1)) [http](http://foodbot.ng/) '
            + '[evil](https://foodbot.ng.evil.com/) [creds](https://user:pw@foodbot.ng/) [data](data:text/html,<b>x</b>)');
        const anchors = Array.from(host.querySelectorAll('a'));
        expect(anchors.map(a => a.getAttribute('href'))).toEqual(['https://foodbot.ng/meal-planner', 'https://docs.foodbot.ng/x']);
        expect(anchors.every(a => a.getAttribute('rel') === 'noopener')).toBeTrue();
        expect(host.textContent).toContain('bad');
        expect(host.textContent).not.toContain('javascript');
        expect(host.querySelectorAll('b').length).toBe(0);
    });

    it('links bare foodbot.ng URLs and leaves others as text', () => {
        const host = render('See https://foodbot.ng/recipes. Or https://example.com/x');
        const anchors = host.querySelectorAll('a');
        expect(anchors.length).toBe(1);
        expect(anchors[0].getAttribute('href')).toBe('https://foodbot.ng/recipes');
        expect(host.textContent).toBe('See https://foodbot.ng/recipes. Or https://example.com/x');
    });

    it('safeHref rejects anything but https on foodbot.ng', () => {
        expect(safeHref('https://foodbot.ng')).toBe('https://foodbot.ng/');
        expect(safeHref('javascript:alert(1)')).toBeNull();
        expect(safeHref('//foodbot.ng/x')).toBeNull();
        expect(safeHref('https://notfoodbot.ng/')).toBeNull();
    });

    it('treats backslash escapes literally', () => {
        expect(render('\\*not italic\\*').textContent).toBe('*not italic*');
    });
});

describe('chat markdown: partial text while typing', () => {
    it('shows an unclosed bold opener plainly, then bold once closed', () => {
        const typing = render('Try **smoky jol', true);
        expect(typing.querySelector('strong')).toBeNull();
        expect(typing.textContent).toBe('Try smoky jol');

        expect(render('Try **smoky jollof**', true).querySelector('strong')?.textContent).toBe('smoky jollof');
        // In the final text an unmatched marker is kept as written.
        expect(render('Try **smoky jol').textContent).toBe('Try **smoky jol');
    });

    it('holds back a lone block marker and a table header without its separator', () => {
        expect(render('Intro\n\n##', true).textContent).toBe('Intro');
        expect(render('Intro\n-', true).textContent).toBe('Intro');
        expect(render('Intro\n| Meal | kcal |', true).textContent).toBe('Intro');
        expect(render('| Meal | kcal |\n|---|---|\n| Jollof', true).querySelector('table')).not.toBeNull();
    });

    it('hides an unclosed JSON fence or JSON object until it is complete', () => {
        expect(render('Picks:\n\n```json\n{"reason": "x", "recipe', true).textContent).toBe('Picks:');
        expect(render('Picks:\n\n{"reason": "x"', true).textContent).toBe('Picks:');
        // A non-JSON code fence still typing shows its text.
        expect(render('```\nboil', true).querySelector('pre')?.textContent).toBe('boil');
    });

    it('never throws on odd input', () => {
        const samples = ['', '*', '**', '***', '`', '[', '[x](', '|', '|-|', '```', '- ', '1.', '# ', '\\', '_a_b_', '**a*b**c*'];
        for (const sample of samples) {
            expect(() => render(sample, true)).not.toThrow();
            expect(() => render(sample, false)).not.toThrow();
        }
    });
});

describe('chat markdown: plain text', () => {
    it('removes markers for screen readers', () => {
        const blocks = parseChatMarkdown('### Plan\n**Jollof** with *plantain*\n\n- rice\n- beans\n\n| a | b |\n|---|---|\n| 1 | 2 |');
        expect(chatMarkdownToText(blocks)).toBe('Plan\n\nJollof with plantain\n\n- rice\n- beans\n\na, b\n1, 2');
    });
});
