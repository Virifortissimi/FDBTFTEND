import { Component, input } from '@angular/core';

export type StatusChipTone = 'neutral' | 'done' | 'warning' | 'error';

/** A small status label (Cooked, Skipped, Expires tomorrow…). Colour is never the only signal: the text says it. */
@Component({
    selector: 'app-status-chip',
    template: `<span class="chip" [class.chip--done]="tone() === 'done'" [class.chip--warning]="tone() === 'warning'" [class.chip--error]="tone() === 'error'"><ng-content></ng-content></span>`,
    styles: [`
        :host { display: inline-flex; }
        .chip { display: inline-flex; align-items: center; padding: 0.125rem 0.5rem; font-size: 0.75rem; font-weight: 600; line-height: 1.4; white-space: nowrap; border: 1px solid var(--border-subtle); border-radius: var(--radius); color: var(--ink-secondary); background: var(--surface-subtle); }
        .chip--done { color: var(--accent); background: var(--accent-tint); border-color: var(--green-100); }
        .chip--warning { color: var(--color-warning); background: var(--color-warning-tint); border-color: transparent; }
        .chip--error { color: var(--color-error); background: var(--color-error-tint); border-color: transparent; }
    `]
})
export class StatusChipComponent {
    readonly tone = input<StatusChipTone>('neutral');
}
