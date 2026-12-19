import { Component, OnInit, booleanAttribute, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WATER_GOAL_MAX_ML, WATER_GOAL_MIN_ML, WaterGoalService } from '../../../core/services/water-goal.service';
import { ToastService } from '../../../core/services/toast.service';
import { toApiError } from '../../../core/api/unwrap';

let nextId = 0;

/**
 * Today's water against the user's target from the API, with where the target comes from and an
 * inline editor (GET/PUT Nutrition/water-goal).
 */
@Component({
    selector: 'app-water-goal',
    imports: [FormsModule],
    template: `
        <div class="water-goal" [class.water-goal--compact]="compact()">
            @if (!compact()) {
                <p class="water-goal__value">
                    {{ litres(consumedMl()) }}
                    <span class="type-body-s">/ {{ goal() ? litres(goal()!.waterMl) : '…' }}</span>
                </p>
                <div class="water-goal__track" role="progressbar" aria-label="Water today"
                    [attr.aria-valuenow]="percent()" aria-valuemin="0" aria-valuemax="100">
                    <div class="water-goal__fill" [style.width.%]="percent()"></div>
                </div>
            }

            @if (!goal()) {
                <p class="water-goal__source type-body-s">Loading your target…</p>
            } @else if (!editing()) {
                <p class="water-goal__source type-body-s">
                    @if (compact()) { {{ percent() }}% · }
                    {{ sourceLabel() }}
                    <button type="button" class="water-goal__edit" (click)="startEdit()"
                        [attr.aria-label]="'Change water target'">Change</button>
                </p>
            } @else {
                <form class="water-goal__form" (ngSubmit)="save()">
                    <label [for]="inputId" class="type-body-s">Daily target (litres)</label>
                    <div class="water-goal__row">
                        <input [id]="inputId" class="form-input" type="number" name="litres" inputmode="decimal"
                            [min]="min / 1000" [max]="max / 1000" step="0.1" required [(ngModel)]="draftLitres">
                        <button type="submit" class="btn-green btn-sm" [disabled]="saving()">Save</button>
                        <button type="button" class="btn-outline btn-sm" (click)="editing.set(false)" [disabled]="saving()">Cancel</button>
                    </div>
                    @if (goal()?.source === 'custom') {
                        <button type="button" class="water-goal__edit" (click)="reset()" [disabled]="saving()">
                            Use the calculated target instead
                        </button>
                    }
                    @if (error()) { <p class="water-goal__error" role="alert">{{ error() }}</p> }
                </form>
            }
        </div>
    `,
    styles: [`
        .water-goal { display: flex; flex-direction: column; gap: 0.5rem; }
        .water-goal__value { font-size: 1.5rem; font-weight: 700; color: var(--ink-primary); }
        .water-goal__track { height: 6px; background: var(--surface-subtle); border-radius: var(--radius); overflow: hidden; }
        .water-goal__fill { height: 100%; background: var(--accent); transition: width 400ms ease; }
        .water-goal__source { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.375rem; }
        .water-goal__edit { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; font-size: 0.8125rem; font-weight: 600; text-decoration: underline; cursor: pointer; }
        .water-goal__edit:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: var(--radius); }
        .water-goal__form { display: flex; flex-direction: column; gap: 0.375rem; }
        .water-goal__row { display: flex; gap: 0.5rem; align-items: center; }
        .water-goal__row .form-input { width: 6rem; }
        .water-goal__error { color: var(--color-error); font-size: 0.8125rem; }
    `]
})
export class WaterGoalComponent implements OnInit {
    private readonly service = inject(WaterGoalService);
    private readonly toast = inject(ToastService);

    /** Water logged today, in ml. */
    readonly consumedMl = input(0);
    /** Compact: one line for the dashboard card, which draws its own value and bar. */
    readonly compact = input(false, { transform: booleanAttribute });

    readonly min = WATER_GOAL_MIN_ML;
    readonly max = WATER_GOAL_MAX_ML;
    readonly inputId = `water-goal-${nextId++}`;
    readonly goal = this.service.goal;
    readonly editing = signal(false);
    readonly saving = signal(false);
    readonly error = signal('');
    draftLitres = 0;

    readonly percent = computed(() => {
        const target = this.goal()?.waterMl ?? 0;
        return target > 0 ? Math.min(100, Math.round((this.consumedMl() / target) * 100)) : 0;
    });
    readonly sourceLabel = computed(() => (this.goal() ? WaterGoalService.sourceLabel(this.goal()!.source) : ''));

    ngOnInit(): void {
        if (!this.goal()) {
            this.service.load().subscribe({ error: () => undefined });
        }
    }

    litres(ml: number | null | undefined): string {
        return WaterGoalService.litres(ml);
    }

    startEdit(): void {
        const goal = this.goal();
        if (!goal) {
            return;
        }
        this.draftLitres = Math.round(goal.waterMl / 100) / 10;
        this.error.set('');
        this.editing.set(true);
    }

    save(): void {
        const ml = Math.round(Number(this.draftLitres) * 1000);
        if (!Number.isFinite(ml) || ml < this.min || ml > this.max) {
            this.error.set(`Enter between ${this.min / 1000} and ${this.max / 1000} litres.`);
            return;
        }
        this.submit(ml);
    }

    reset(): void {
        this.submit(null);
    }

    private submit(ml: number | null): void {
        this.saving.set(true);
        this.error.set('');
        this.service.update(ml).subscribe({
            next: goal => {
                this.saving.set(false);
                this.editing.set(false);
                this.toast.success(`Water target set to ${this.litres(goal.waterMl)}.`);
            },
            error: err => {
                this.saving.set(false);
                this.error.set(toApiError(err, 'Could not save the target.').message);
            }
        });
    }
}
