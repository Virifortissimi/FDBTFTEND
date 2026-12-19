import { Component, DestroyRef, EventEmitter, Output, computed, inject, input, signal } from '@angular/core';
import { CodeLanguage, tokenizeCode } from './code-highlight';

export interface CodePanelSample {
    label: string;
    language: string;
    code: string;
}

let nextPanelId = 0;

/**
 * A code block for the developer docs: optional language tabs, light syntax colouring
 * and a copy button that says "Copied" for a moment.
 */
@Component({
    selector: 'app-code-panel',
    templateUrl: './code-panel.component.html',
    styleUrl: './code-panel.component.css'
})
export class CodePanelComponent {
    private readonly destroyRef = inject(DestroyRef);
    private copiedTimer: ReturnType<typeof setTimeout> | null = null;

    readonly samples = input.required<CodePanelSample[]>();
    /** The label of the tab to show. Falls back to the first sample. */
    readonly selected = input<string | null>(null);
    /** Shown on the left of the bar, for example "Request" or "Response". */
    readonly heading = input<string>('');
    /** A short status shown after the heading, for example "200 OK". */
    readonly status = input<string>('');
    /** Wrap long lines instead of scrolling sideways. */
    readonly wrap = input<boolean>(false);

    @Output() readonly selectedChange = new EventEmitter<string>();

    protected readonly id = `code-panel-${nextPanelId++}`;
    protected readonly copied = signal(false);
    private readonly localSelection = signal<string | null>(null);

    protected readonly current = computed(() => {
        const samples = this.samples();
        const wanted = this.selected() ?? this.localSelection();
        return samples.find(sample => sample.label === wanted) ?? samples[0];
    });

    protected readonly tokens = computed(() => {
        const sample = this.current();
        return sample ? tokenizeCode(sample.code, sample.language as CodeLanguage) : [];
    });

    constructor() {
        this.destroyRef.onDestroy(() => {
            if (this.copiedTimer) {
                clearTimeout(this.copiedTimer);
            }
        });
    }

    protected select(label: string): void {
        this.localSelection.set(label);
        this.selectedChange.emit(label);
    }

    /** Left and right arrows move between tabs, as in a standard tab list. */
    protected onTabKey(event: KeyboardEvent, index: number): void {
        const samples = this.samples();
        let next = -1;
        if (event.key === 'ArrowRight') next = (index + 1) % samples.length;
        if (event.key === 'ArrowLeft') next = (index - 1 + samples.length) % samples.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = samples.length - 1;
        if (next < 0) {
            return;
        }

        event.preventDefault();
        this.select(samples[next].label);
        const tabs = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
        tabs?.[next]?.focus();
    }

    protected async copy(): Promise<void> {
        const code = this.current()?.code;
        if (!code || typeof navigator === 'undefined' || !navigator.clipboard) {
            return;
        }

        try {
            await navigator.clipboard.writeText(code);
        } catch {
            return;
        }

        this.copied.set(true);
        if (this.copiedTimer) {
            clearTimeout(this.copiedTimer);
        }
        this.copiedTimer = setTimeout(() => this.copied.set(false), 2000);
    }
}
