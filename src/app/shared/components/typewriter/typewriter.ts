/**
 * Timing rules for chat replies that "type" themselves out. Kept free of Angular so the
 * pacing can be tested without timers; `TypewriterComponent` drives it.
 */
export interface TypewriterPacing {
    /** Slowest speed, used for short replies. */
    charsPerSecond: number;
    /** A whole reply never takes longer than this to appear. */
    maxDurationMs: number;
    /** While streaming, a backlog of new text is caught up within this time. */
    streamCatchUpMs: number;
}

export const DEFAULT_TYPEWRITER_PACING: TypewriterPacing = {
    charsPerSecond: 50,
    maxDurationMs: 2800,
    streamCatchUpMs: 1000
};

/** Moves `index` forward to the end of the word it falls in, so words appear whole. */
export function snapToWordEnd(text: string, index: number): number {
    if (index <= 0) {
        return 0;
    }

    let end = Math.min(index, text.length);
    while (end < text.length && !/\s/.test(text[end])) {
        end++;
    }

    return end;
}

export function commonPrefixLength(a: string, b: string): number {
    const max = Math.min(a.length, b.length);
    let i = 0;
    while (i < max && a.charCodeAt(i) === b.charCodeAt(i)) {
        i++;
    }

    return i;
}

/**
 * Reveals a target text a few words at a time. The target may grow (streamed chunks) or be
 * replaced (the final message can differ from the stream); shown text is kept when it is
 * still a prefix of the new target.
 */
export class TypewriterState {
    private target = '';
    private position = 0;
    private shown = 0;
    private rate = 0;
    private rateFor = -1;

    constructor(private readonly pacing: TypewriterPacing = DEFAULT_TYPEWRITER_PACING) { }

    get visibleText(): string {
        return this.target.slice(0, this.shown);
    }

    get caughtUp(): boolean {
        return this.shown >= this.target.length;
    }

    /** Sets the full text to reveal. */
    setTarget(text: string, streaming: boolean): void {
        if (text === this.target && this.rateFor === text.length) {
            return;
        }

        const keep = commonPrefixLength(this.visibleText, text);
        this.target = text;
        this.shown = Math.min(this.shown, keep);
        this.position = Math.min(this.position, this.shown);

        // Lock a speed for the text still to come, so a long reply finishes in time
        // without slowing down as it nears the end.
        const remaining = text.length - this.shown;
        const windowMs = streaming ? this.pacing.streamCatchUpMs : this.pacing.maxDurationMs;
        this.rate = Math.max(this.pacing.charsPerSecond, (remaining * 1000) / windowMs);
        this.rateFor = text.length;
    }

    /** Advances by `elapsedMs`; returns true when the visible text changed. */
    advance(elapsedMs: number): boolean {
        if (this.caughtUp) {
            return false;
        }

        this.position = Math.min(this.target.length, this.position + (this.rate * elapsedMs) / 1000);
        const next = Math.max(this.shown, snapToWordEnd(this.target, Math.ceil(this.position)));
        if (next === this.shown) {
            return false;
        }

        this.shown = next;
        return true;
    }

    /** Shows everything at once. */
    finish(): void {
        this.shown = this.target.length;
        this.position = this.shown;
    }
}

/**
 * Remembers which chat messages have already been shown in full, so only new replies type
 * out: history present when a chat opens is settled up front, and a reply is settled once
 * it finishes typing.
 */
export class ChatRevealTracker {
    private readonly settled = new Set<string>();
    private readonly typed = new Set<string>();

    settleAll(keys: Iterable<string>): void {
        for (const key of keys) {
            this.settled.add(key);
        }
    }

    /** Called when a reply finished typing. */
    markTyped(key: string): void {
        this.settled.add(key);
        this.typed.add(key);
    }

    isSettled(key: string): boolean {
        return this.settled.has(key);
    }

    /** True for replies that typed out in this view (their cards fade in). */
    wasTyped(key: string): boolean {
        return this.typed.has(key);
    }

    /** The first key not yet settled: replies type one at a time, in order. */
    firstUnsettled(keys: Iterable<string>): string | null {
        for (const key of keys) {
            if (!this.settled.has(key)) {
                return key;
            }
        }

        return null;
    }

    clear(): void {
        this.settled.clear();
        this.typed.clear();
    }
}

/** Distance in px from the bottom under which a chat keeps following new text. */
export const STICK_TO_BOTTOM_PX = 120;

export function isNearBottom(element: HTMLElement, thresholdPx = STICK_TO_BOTTOM_PX): boolean {
    return element.scrollHeight - element.scrollTop - element.clientHeight <= thresholdPx;
}
