import { isPlatformBrowser } from '@angular/common';
import {
    AfterViewInit,
    Component,
    ElementRef,
    EventEmitter,
    InjectionToken,
    Input,
    NgZone,
    OnChanges,
    OnDestroy,
    Output,
    PLATFORM_ID,
    ViewChild,
    ViewEncapsulation,
    inject
} from '@angular/core';
import { DEFAULT_TYPEWRITER_PACING, TypewriterPacing, TypewriterState } from './typewriter';
import { chatMarkdownToText, parseChatMarkdown, renderChatMarkdown } from './chat-markdown';

/** True when the user asked for less motion; replies then appear at once. */
export const TYPEWRITER_REDUCED_MOTION = new InjectionToken<() => boolean>('TYPEWRITER_REDUCED_MOTION', {
    providedIn: 'root',
    factory: () => () => typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches
});

export const TYPEWRITER_PACING = new InjectionToken<TypewriterPacing>('TYPEWRITER_PACING', {
    providedIn: 'root',
    factory: () => DEFAULT_TYPEWRITER_PACING
});

const FRAME_MS = 40;

/**
 * Shows a chat reply as if it is being typed. Used by every chat surface.
 *
 * - `animate` is read once: pass false for history so it renders instantly.
 * - While `streaming` is true the text may keep growing; new chunks are typed out too.
 * - `done` fires once, after the whole reply is visible and streaming has ended.
 * - `progress` fires (outside Angular) whenever more text appears, for scroll pinning.
 *
 * Screen readers do not hear each word: the typed text is hidden from them and the final
 * reply is put once into a polite live region.
 *
 * With `markdown` set the text is parsed (`chat-markdown.ts`) and built as DOM nodes, never
 * as HTML. While a reply is still typing it is parsed in partial mode, so half-typed markup is
 * held back instead of flashing; the finished reply is parsed in full.
 */
@Component({
    selector: 'fb-typewriter',
    template: `<span #visible class="fb-typewriter__text"></span><span #live class="sr-only"></span>`,
    styleUrl: './chat-markdown.css',
    // The Markdown nodes are built in code and carry no Angular attributes, so the styles must not be scoped.
    encapsulation: ViewEncapsulation.None,
    host: { class: 'fb-typewriter', '[class.fb-typewriter--md]': 'markdown' }
})
export class TypewriterComponent implements OnChanges, AfterViewInit, OnDestroy {
    @Input() text = '';
    @Input() animate = false;
    @Input() streaming = false;
    /** Holds a reply back (shown empty) until earlier replies finish typing. */
    @Input() hold = false;
    /** Render the reply's Markdown (bold, lists, tables...) instead of plain text. */
    @Input() markdown = false;
    @Output() done = new EventEmitter<void>();
    @Output() progress = new EventEmitter<void>();

    @ViewChild('visible', { static: true }) private visibleRef!: ElementRef<HTMLSpanElement>;
    @ViewChild('live', { static: true }) private liveRef!: ElementRef<HTMLSpanElement>;

    private readonly zone = inject(NgZone);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly reducedMotion = inject(TYPEWRITER_REDUCED_MOTION);
    private readonly state = new TypewriterState(inject(TYPEWRITER_PACING));

    /** Fixed at first render: a new reply (typed / announced) or history (plain). */
    private isNew: boolean | null = null;
    private instant = false;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private lastTick = 0;
    private finished = false;
    private viewReady = false;
    /** What the visible element shows now, so unchanged frames skip re-rendering. */
    private renderedKey: string | null = null;

    ngOnChanges(): void {
        if (this.isNew === null) {
            this.isNew = this.animate && this.isBrowser;
            this.instant = !this.isNew || this.reducedMotion();
        }

        if (this.viewReady) {
            this.update();
        }
    }

    ngAfterViewInit(): void {
        this.viewReady = true;
        if (this.isNew) {
            // The typed text is hidden from screen readers; the live region speaks the final reply once.
            this.visibleRef.nativeElement.setAttribute('aria-hidden', 'true');
            this.liveRef.nativeElement.setAttribute('aria-live', 'polite');
            this.liveRef.nativeElement.setAttribute('aria-atomic', 'true');
        }

        this.update();
    }

    ngOnDestroy(): void {
        this.stopTimer();
    }

    private update(): void {
        if (!this.isNew) {
            this.render(this.text);
            return;
        }

        if (this.hold) {
            this.render('');
            return;
        }

        this.state.setTarget(this.text, this.streaming);
        if (this.instant) {
            this.state.finish();
            this.render(this.state.visibleText);
            this.progress.emit();
            this.checkFinished();
            return;
        }

        this.setTyping(true);
        this.startTimer();
    }

    private startTimer(): void {
        if (this.timer !== null) {
            return;
        }

        this.lastTick = Date.now();
        this.zone.runOutsideAngular(() => {
            this.timer = setTimeout(() => this.tick(), FRAME_MS);
        });
    }

    private stopTimer(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }

    private tick(): void {
        this.timer = null;
        const now = Date.now();
        const elapsed = Math.max(FRAME_MS, now - this.lastTick);
        this.lastTick = now;

        if (this.state.advance(elapsed)) {
            this.render(this.state.visibleText);
            this.progress.emit();
        }

        if (!this.state.caughtUp) {
            this.startTimer();
            return;
        }

        this.checkFinished();
    }

    /** Ends typing once everything is visible and no more chunks are coming. */
    private checkFinished(): void {
        const complete = this.state.caughtUp && !this.streaming;
        if (!this.instant) {
            // Caught up with a stream: keep the caret while waiting for more.
            this.setTyping(!complete);
        }

        if (!complete) {
            return;
        }

        // The last frame may have been parsed as partial text; show the finished reply in full.
        this.render(this.state.visibleText);

        if (this.finished) {
            // A later correction to a finished reply (rare): keep the spoken copy accurate.
            this.liveRef.nativeElement.textContent = this.spokenText();
            return;
        }

        this.finished = true;
        // Deferred so the live region exists before it changes and Angular is not mid-check.
        this.zone.runOutsideAngular(() => setTimeout(() => {
            this.liveRef.nativeElement.textContent = this.spokenText();
            this.zone.run(() => this.done.emit());
        }, this.instant ? 60 : 0));
    }

    private render(text: string): void {
        const element = this.visibleRef.nativeElement;
        if (!this.markdown) {
            if (element.textContent !== text) {
                element.textContent = text;
            }
            return;
        }

        // Still typing (or still streaming): parse as partial so unclosed markup waits.
        const partial = !!this.isNew && (this.streaming || !this.state.caughtUp);
        const key = (partial ? 'partial:' : 'final:') + text;
        if (this.renderedKey === key) {
            return;
        }

        this.renderedKey = key;
        element.classList.add('fb-md');
        element.replaceChildren(renderChatMarkdown(parseChatMarkdown(text, { partial }), element.ownerDocument));
    }

    /** The reply for screen readers: plain words, without Markdown markers. */
    private spokenText(): string {
        return this.markdown ? chatMarkdownToText(parseChatMarkdown(this.text)) : this.text;
    }

    private setTyping(typing: boolean): void {
        this.host.nativeElement.classList.toggle('is-typing', typing);
    }
}
