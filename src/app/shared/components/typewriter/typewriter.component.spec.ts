import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { TYPEWRITER_REDUCED_MOTION, TypewriterComponent } from './typewriter.component';
import { ChatRevealTracker, TypewriterState, commonPrefixLength, snapToWordEnd } from './typewriter';

const PACING = { charsPerSecond: 50, maxDurationMs: 2800, streamCatchUpMs: 1000 };

describe('TypewriterState', () => {
    it('reveals a whole message word by word within the time cap', () => {
        const state = new TypewriterState(PACING);
        const text = 'Jollof rice is a West African dish cooked in a rich tomato and pepper base.';
        state.setTarget(text, false);

        state.advance(40);
        const first = state.visibleText;
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(text.length);
        expect(text.startsWith(first)).toBeTrue();
        // Words appear whole: the next character is a space or the end.
        expect(text.charAt(first.length) === '' || /\s/.test(text.charAt(first.length))).toBeTrue();

        let elapsed = 40;
        while (!state.caughtUp && elapsed < 5000) {
            state.advance(40);
            elapsed += 40;
        }
        expect(state.visibleText).toBe(text);
        expect(elapsed).toBeLessThanOrEqual(PACING.maxDurationMs + 40);
    });

    it('speeds up long messages so they never take more than the cap', () => {
        const state = new TypewriterState(PACING);
        const text = 'word '.repeat(600);
        state.setTarget(text, false);
        let elapsed = 0;
        while (!state.caughtUp) {
            state.advance(40);
            elapsed += 40;
        }
        expect(elapsed).toBeLessThanOrEqual(PACING.maxDurationMs + 80);
    });

    it('keeps typed text when streamed chunks extend the target', () => {
        const state = new TypewriterState(PACING);
        state.setTarget('Hello there', true);
        state.advance(1000);
        expect(state.visibleText).toBe('Hello there');

        state.setTarget('Hello there, friend', true);
        expect(state.visibleText).toBe('Hello there');
        state.advance(1000);
        expect(state.visibleText).toBe('Hello there, friend');
    });

    it('rewinds only to the shared prefix when the final text differs', () => {
        const state = new TypewriterState(PACING);
        state.setTarget('Try egusi soup', true);
        state.advance(2000);
        state.setTarget('Try egusi stew. Contains peanuts.', false);
        expect(state.visibleText).toBe('Try egusi s');
    });

    it('helpers snap to word ends and find shared prefixes', () => {
        expect(snapToWordEnd('one two', 1)).toBe(3);
        expect(snapToWordEnd('one two', 0)).toBe(0);
        expect(snapToWordEnd('one two', 99)).toBe(7);
        expect(commonPrefixLength('abc', 'abd')).toBe(2);
    });
});

describe('ChatRevealTracker', () => {
    it('treats history as settled and new replies as typing, one at a time', () => {
        const tracker = new ChatRevealTracker();
        tracker.settleAll(['a', 'b']);
        expect(tracker.isSettled('a')).toBeTrue();
        expect(tracker.wasTyped('a')).toBeFalse();
        expect(tracker.firstUnsettled(['a', 'b', 'c', 'd'])).toBe('c');

        tracker.markTyped('c');
        expect(tracker.isSettled('c')).toBeTrue();
        expect(tracker.wasTyped('c')).toBeTrue();
        expect(tracker.firstUnsettled(['a', 'b', 'c', 'd'])).toBe('d');
    });
});

describe('TypewriterComponent', () => {
    let reducedMotion = false;

    function create(inputs: Partial<TypewriterComponent>): ComponentFixture<TypewriterComponent> {
        TestBed.configureTestingModule({
            imports: [TypewriterComponent],
            providers: [{ provide: TYPEWRITER_REDUCED_MOTION, useValue: () => reducedMotion }]
        });
        const fixture = TestBed.createComponent(TypewriterComponent);
        Object.entries(inputs).forEach(([key, value]) => fixture.componentRef.setInput(key, value));
        fixture.detectChanges();
        return fixture;
    }

    const visible = (fixture: ComponentFixture<TypewriterComponent>) =>
        (fixture.nativeElement as HTMLElement).querySelector('.fb-typewriter__text') as HTMLElement;
    const live = (fixture: ComponentFixture<TypewriterComponent>) =>
        (fixture.nativeElement as HTMLElement).querySelector('.sr-only') as HTMLElement;

    beforeEach(() => reducedMotion = false);

    it('renders history instantly without a live region', () => {
        const fixture = create({ text: 'Old reply', animate: false });
        expect(visible(fixture).textContent).toBe('Old reply');
        expect(visible(fixture).hasAttribute('aria-hidden')).toBeFalse();
        expect(live(fixture).hasAttribute('aria-live')).toBeFalse();
        expect((fixture.nativeElement as HTMLElement).classList).not.toContain('is-typing');
    });

    it('types a whole new message, then announces it once and fires done', fakeAsync(() => {
        const text = 'Egusi soup is a thick, savoury soup made with ground melon seeds.';
        const fixture = create({ text, animate: true });
        let done = 0;
        fixture.componentInstance.done.subscribe(() => done++);
        const host = fixture.nativeElement as HTMLElement;

        expect(visible(fixture).getAttribute('aria-hidden')).toBe('true');
        expect(live(fixture).getAttribute('aria-live')).toBe('polite');
        expect(host.classList).toContain('is-typing');

        tick(200);
        const partial = visible(fixture).textContent ?? '';
        expect(partial.length).toBeGreaterThan(0);
        expect(partial.length).toBeLessThan(text.length);
        expect(live(fixture).textContent).toBe('');

        tick(3000);
        flush();
        expect(visible(fixture).textContent).toBe(text);
        expect(live(fixture).textContent).toBe(text);
        expect(host.classList).not.toContain('is-typing');
        expect(done).toBe(1);
    }));

    it('types streamed chunks as they arrive and finishes when streaming ends', fakeAsync(() => {
        const fixture = create({ text: 'Here is', animate: true, streaming: true });
        let done = 0;
        fixture.componentInstance.done.subscribe(() => done++);

        tick(1200);
        expect(visible(fixture).textContent).toBe('Here is');
        expect((fixture.nativeElement as HTMLElement).classList).toContain('is-typing');
        expect(done).toBe(0);

        fixture.componentRef.setInput('text', 'Here is a recipe for doro wat.');
        fixture.detectChanges();
        tick(1200);
        expect(visible(fixture).textContent).toBe('Here is a recipe for doro wat.');
        expect(done).toBe(0);

        fixture.componentRef.setInput('text', 'Here is a recipe for doro wat. Contains egg.');
        fixture.componentRef.setInput('streaming', false);
        fixture.detectChanges();
        tick(3000);
        flush();
        expect(visible(fixture).textContent).toBe('Here is a recipe for doro wat. Contains egg.');
        expect(live(fixture).textContent).toBe('Here is a recipe for doro wat. Contains egg.');
        expect(done).toBe(1);
    }));

    it('shows new messages at once when reduced motion is preferred', fakeAsync(() => {
        reducedMotion = true;
        const fixture = create({ text: 'Instant reply', animate: true });
        let done = 0;
        fixture.componentInstance.done.subscribe(() => done++);

        expect(visible(fixture).textContent).toBe('Instant reply');
        expect((fixture.nativeElement as HTMLElement).classList).not.toContain('is-typing');
        flush();
        expect(live(fixture).textContent).toBe('Instant reply');
        expect(done).toBe(1);
    }));

    it('waits while held back by an earlier reply', fakeAsync(() => {
        const fixture = create({ text: 'Second reply', animate: true, hold: true });
        tick(3000);
        expect(visible(fixture).textContent).toBe('');

        fixture.componentRef.setInput('hold', false);
        fixture.detectChanges();
        tick(3000);
        flush();
        expect(visible(fixture).textContent).toBe('Second reply');
    }));

    describe('with markdown', () => {
        it('renders history as formatted nodes at once', () => {
            const fixture = create({ text: '### Plan\n- **Jollof** rice\n- beans', animate: false, markdown: true });
            const shown = visible(fixture);
            expect(shown.querySelector('.fb-md-heading')?.textContent).toBe('Plan');
            expect(shown.querySelectorAll('li').length).toBe(2);
            expect(shown.querySelector('li strong')?.textContent).toBe('Jollof');
            expect(shown.textContent).not.toContain('**');
        });

        it('never turns reply text into elements', () => {
            const fixture = create({ text: '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>', animate: false, markdown: true });
            expect(visible(fixture).querySelector('img, script')).toBeNull();
            expect(visible(fixture).textContent).toContain('<script>');
            expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
        });

        it('holds back unclosed markup while typing and announces plain text once', fakeAsync(() => {
            const fixture = create({ text: 'Try **smoky', animate: true, streaming: true, markdown: true });
            tick(1200);
            expect(visible(fixture).querySelector('strong')).toBeNull();
            expect(visible(fixture).textContent).toBe('Try smoky');

            fixture.componentRef.setInput('text', 'Try **smoky jollof** tonight.\n\n```json\n{"recipe_ids": ["r1"]}\n```');
            fixture.componentRef.setInput('streaming', false);
            fixture.detectChanges();
            tick(3000);
            flush();
            expect(visible(fixture).querySelector('strong')?.textContent).toBe('smoky jollof');
            expect(visible(fixture).textContent).toBe('Try smoky jollof tonight.');
            expect(live(fixture).textContent).toBe('Try smoky jollof tonight.');
        }));

        it('shows the final text when it differs from the stream', fakeAsync(() => {
            const fixture = create({ text: 'Egusi soup with **crayfish**', animate: true, streaming: true, markdown: true });
            tick(1500);
            fixture.componentRef.setInput('text', 'Egusi soup.\n\n**Contains peanuts.**');
            fixture.componentRef.setInput('streaming', false);
            fixture.detectChanges();
            tick(3000);
            flush();
            expect(visible(fixture).textContent).toBe('Egusi soup.Contains peanuts.');
            expect(visible(fixture).querySelector('strong')?.textContent).toBe('Contains peanuts.');
        }));
    });
});
