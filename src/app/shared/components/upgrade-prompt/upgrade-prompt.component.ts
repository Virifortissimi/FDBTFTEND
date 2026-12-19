import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * The upgrade note shown when a plan does not include a feature. The message comes from the
 * entitlement (the server words it), so plan names are never hard-coded here.
 */
@Component({
    selector: 'app-upgrade-prompt',
    imports: [RouterLink],
    template: `
        <div class="upgrade-note" role="note">
            <span>{{ message() || fallback() }}</span>
            <a routerLink="/pricing" class="btn-outline btn-sm">See plans</a>
        </div>
    `,
    styles: [`
        :host { display: block; }
        .upgrade-note { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.875rem 1rem; font-size: 0.875rem; color: var(--ink-primary); background: var(--surface-subtle); border: 1px solid var(--border-subtle); border-radius: var(--radius); }
    `]
})
export class UpgradePromptComponent {
    readonly message = input<string | null | undefined>('');
    readonly fallback = input('This needs a paid plan.');
}
