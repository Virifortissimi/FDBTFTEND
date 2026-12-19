import { Component, EventEmitter, Output, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toApiError } from '../../../core/api/unwrap';
import { COACH_SAFETY_NOTE, CoachAdjustmentDto, CoachDecision, CoachService } from '../../../core/services/coach.service';
import { AdaptiveCoachMode } from '../../../core/services/entitlement.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusChipComponent } from '../status-chip/status-chip.component';
import { UpgradePromptComponent } from '../upgrade-prompt/upgrade-prompt.component';

/**
 * This week's coach review: the change, the explanation and the decisions the plan allows
 * (apply / reject when suggested; revert for 7 days after a change, where the plan includes it).
 */
@Component({
    selector: 'app-coach-review-card',
    imports: [RouterLink, StatusChipComponent, UpgradePromptComponent],
    template: `
        <section class="card coach-card" aria-labelledby="coach-card-title">
            <div class="coach-card__head">
                <div>
                    <p class="type-overline">Weekly review</p>
                    <h2 id="coach-card-title" class="type-title">{{ title() }}</h2>
                </div>
                @if (review()) {
                    <app-status-chip [tone]="review()!.status === 'proposed' ? 'warning' : review()!.status.includes('applied') ? 'done' : 'neutral'">
                        {{ statusLabel(review()!.status) }}
                    </app-status-chip>
                }
            </div>

            @if (review(); as r) {
                <p class="coach-card__explanation">{{ r.explanation }}</p>
                @if (r.deltaKcal) {
                    <dl class="coach-card__targets">
                        <div><dt>Before</dt><dd>{{ targets(r.previousTargets) }}</dd></div>
                        <div><dt>{{ r.status === 'proposed' ? 'Suggested' : 'After' }}</dt><dd>{{ targets(r.newTargets) }}</dd></div>
                    </dl>
                }
                @if (error()) { <p class="coach-card__error" role="alert">{{ error() }}</p> }
                <div class="coach-card__actions">
                    @if (r.canApply && mode() !== 'preview') {
                        <button type="button" class="btn-green btn-sm" [disabled]="busy()" (click)="decide('apply')">Apply</button>
                        <button type="button" class="btn-outline btn-sm" [disabled]="busy()" (click)="decide('reject')">Keep my targets</button>
                    }
                    @if (r.canRevert && mode() === 'auto_apply') {
                        <button type="button" class="btn-outline btn-sm" [disabled]="busy()" (click)="decide('revert')">Undo this change</button>
                    }
                    @if (showLink()) { <a routerLink="/coach" class="btn-ghost btn-sm">Coach settings</a> }
                </div>
            } @else {
                <p class="type-body-s">
                    @if (mode() === 'preview') {
                        See what the coach would change this week from your logs, weight and activity.
                    } @else {
                        Each week the coach looks at what you logged, your weight trend and your activity, and suggests a small change to your targets.
                    }
                </p>
                <div class="coach-card__actions">
                    @if (showLink()) {
                        <a routerLink="/coach" class="btn-outline btn-sm">{{ mode() === 'preview' ? 'Preview this week' : 'Set up the weekly review' }}</a>
                    }
                </div>
            }

            @if (mode() === 'preview' && upgradeMessage()) {
                <app-upgrade-prompt [message]="upgradeMessage()"></app-upgrade-prompt>
            }
            <p class="coach-card__safety">{{ safetyNote }}</p>
        </section>
    `,
    styles: [`
        .coach-card { display: flex; flex-direction: column; gap: 0.875rem; }
        .coach-card__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
        .coach-card__explanation { font-size: 0.9375rem; color: var(--ink-primary); line-height: 1.6; }
        .coach-card__targets { display: grid; gap: 0.5rem; margin: 0; font-size: 0.875rem; }
        .coach-card__targets div { display: flex; flex-wrap: wrap; gap: 0.5rem; }
        .coach-card__targets dt { min-width: 5.5rem; font-weight: 600; color: var(--ink-secondary); }
        .coach-card__targets dd { margin: 0; color: var(--ink-primary); }
        .coach-card__actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
        .coach-card__actions:empty { display: none; }
        .coach-card__error { color: var(--color-error); font-size: 0.875rem; }
        .coach-card__safety { font-size: 0.8125rem; color: var(--ink-secondary); }
    `]
})
export class CoachReviewCardComponent {
    private readonly coach = inject(CoachService);
    private readonly toast = inject(ToastService);

    readonly review = input<CoachAdjustmentDto | null>(null);
    readonly mode = input<AdaptiveCoachMode>('preview');
    readonly upgradeMessage = input<string | null | undefined>('');
    /** Link to /coach (off on the coach page itself). */
    readonly showLink = input(true);
    @Output() readonly decided = new EventEmitter<CoachAdjustmentDto>();

    readonly busy = signal(false);
    readonly error = signal('');
    readonly safetyNote = COACH_SAFETY_NOTE;

    readonly title = computed(() => {
        const r = this.review();
        if (!r) return 'Your targets, adjusted to how you are doing';
        return r.deltaKcal ? `${CoachService.deltaLabel(r.deltaKcal)} a day` : 'No change this week';
    });

    statusLabel(status: string): string {
        return CoachService.statusLabel(status);
    }

    targets(t: CoachAdjustmentDto['newTargets']): string {
        return CoachService.targetsLabel(t);
    }

    decide(decision: CoachDecision): void {
        const r = this.review();
        if (!r || this.busy()) return;
        this.busy.set(true);
        this.error.set('');
        this.coach.decide(r.id, decision).subscribe({
            next: updated => {
                this.busy.set(false);
                this.decided.emit(updated);
                this.toast.success(decision === 'apply' ? 'New targets applied.' : decision === 'reject' ? 'Your targets stay as they are.' : 'Your previous targets are back.');
            },
            error: err => {
                this.busy.set(false);
                this.error.set(toApiError(err, 'Could not save that. Try again.').message);
            }
        });
    }
}
