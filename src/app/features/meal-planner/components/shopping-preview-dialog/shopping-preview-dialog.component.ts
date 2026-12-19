import { Component, ElementRef, EventEmitter, OnInit, Output, computed, inject, input, signal } from '@angular/core';
import { toApiError } from '../../../../core/api/unwrap';
import { AcceptMealPlanResultDto, MealPlanService, ShoppingPreviewDto, ShoppingPreviewLineDto } from '../../services/meal-plan.service';

interface PreviewSection {
    key: string;
    title: string;
    hint: string;
    lines: ShoppingPreviewLineDto[];
}

/**
 * "Accept plan": shows what accepting would do to the shopping list (MealPlans/{id}/shopping-preview),
 * then accepts (MealPlans/{id}/accept).
 */
@Component({
    selector: 'app-shopping-preview-dialog',
    imports: [],
    template: `
        <div class="preview-backdrop" (click)="close()">
            <div class="card preview-dialog" role="dialog" aria-modal="true" aria-labelledby="preview-title"
                tabindex="-1" (click)="$event.stopPropagation()" (keydown.escape)="close()">
                <div class="flex items-start justify-between gap-4">
                    <div>
                        <h2 id="preview-title" class="type-title">{{ title() }}</h2>
                        <p class="type-body-s">Your shopping list gets what the plan needs from today on.</p>
                    </div>
                    <button type="button" class="preview-close" aria-label="Close" (click)="close()">×</button>
                </div>

                <label class="preview-option">
                    <input type="checkbox" [checked]="usePantry" (change)="usePantry = $any($event.target).checked; load()">
                    <span>Leave out what's in my pantry</span>
                </label>

                @if (loading()) {
                    <p class="type-body-s" role="status">Working out your list…</p>
                } @else if (error()) {
                    <p class="preview-error" role="alert">{{ error() }}</p>
                    <button type="button" class="btn-outline btn-sm" (click)="load()">Try again</button>
                } @else if (preview()) {
                    @if (!sections().length && !preview()!.unparsed.length) {
                        <p class="type-body-s">Nothing to add. Your list already has everything.</p>
                    }
                    @for (section of sections(); track section.key) {
                        <section class="preview-section">
                            <h3 class="preview-section__title">{{ section.title }} <span class="type-body-s">({{ section.lines.length }})</span></h3>
                            <p class="type-body-s">{{ section.hint }}</p>
                            <ul>
                                @for (line of section.lines; track line.ingredientKey + line.name) {
                                    <li>
                                        <span>{{ line.name }}</span>
                                        <span class="type-body-s">{{ line.quantity }}</span>
                                        @if (line.forMeals.length) {
                                            <small class="preview-for">For: {{ line.forMeals.join(', ') }}</small>
                                        }
                                    </li>
                                }
                            </ul>
                        </section>
                    }
                    @if (preview()!.unparsed.length) {
                        <section class="preview-section">
                            <h3 class="preview-section__title">Couldn't read <span class="type-body-s">({{ preview()!.unparsed.length }})</span></h3>
                            <p class="type-body-s">Add these yourself if you need them.</p>
                            <ul>
                                @for (line of preview()!.unparsed; track $index) { <li>{{ line }}</li> }
                            </ul>
                        </section>
                    }

                    <label class="preview-option">
                        <input type="checkbox" [checked]="replaceList" (change)="replaceList = $any($event.target).checked">
                        <span>Replace my current list instead of adding to it</span>
                    </label>
                }

                <div class="preview-actions">
                    <button type="button" class="btn-outline" (click)="close()" [disabled]="accepting()">Cancel</button>
                    <button type="button" class="btn-green" (click)="accept()" [disabled]="loading() || accepting() || !!error()">
                        {{ accepting() ? 'Saving…' : confirmLabel() }}
                    </button>
                </div>
            </div>
        </div>
    `,
    styles: [`
        .preview-backdrop { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; padding: 1rem; background: rgba(17, 17, 17, 0.4); }
        .preview-close { width: 2rem; height: 2rem; border-radius: var(--radius); border: 1px solid var(--border-subtle); background: var(--surface-base); color: var(--ink-secondary); cursor: pointer; }
        .preview-close:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
        .preview-dialog { width: 100%; box-shadow: var(--shadow-overlay); max-width: 34rem; max-height: 85vh; overflow-y: auto; display: flex; flex-direction: column; gap: 1rem; }
        .preview-dialog:focus { outline: none; }
        .preview-option { display: flex; align-items: center; gap: 0.5rem; font-size: 0.875rem; color: var(--ink-primary); cursor: pointer; }
        .preview-option input { width: 1rem; height: 1rem; accent-color: var(--accent); }
        .preview-section ul { list-style: none; padding: 0; margin: 0.5rem 0 0; display: flex; flex-direction: column; }
        .preview-section li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 0.75rem; padding: 0.5rem 0; border-bottom: 1px solid var(--border-faint); font-size: 0.875rem; color: var(--ink-primary); }
        .preview-section__title { font-size: 0.9375rem; font-weight: 600; color: var(--ink-primary); }
        .preview-for { flex-basis: 100%; color: var(--ink-secondary); font-size: 0.75rem; }
        .preview-error { color: var(--color-error); font-size: 0.875rem; }
        .preview-actions { display: flex; justify-content: flex-end; gap: 0.75rem; }
    `]
})
export class ShoppingPreviewDialogComponent implements OnInit {
    private readonly mealPlans = inject(MealPlanService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    readonly planId = input.required<string>();
    /** draft plans are accepted; accepted plans just refill the list. */
    readonly planStatus = input<string>('accepted');
    @Output() readonly accepted = new EventEmitter<AcceptMealPlanResultDto>();
    @Output() readonly closed = new EventEmitter<void>();

    readonly preview = signal<ShoppingPreviewDto | null>(null);
    readonly loading = signal(false);
    readonly accepting = signal(false);
    readonly error = signal('');
    usePantry = true;
    replaceList = false;

    readonly title = computed(() => (this.planStatus() === 'draft' ? 'Accept this plan' : 'Add this plan to your shopping list'));
    readonly confirmLabel = computed(() => (this.planStatus() === 'draft' ? 'Accept plan' : 'Update shopping list'));
    readonly sections = computed<PreviewSection[]>(() => {
        const p = this.preview();
        if (!p) {
            return [];
        }
        return [
            { key: 'add', title: 'New items', hint: 'Added to your list.', lines: p.toAdd },
            { key: 'increase', title: 'More of', hint: 'Already on your list. The amount goes up.', lines: p.toIncrease },
            { key: 'pantry', title: 'In your pantry', hint: 'Left off the list.', lines: p.coveredByPantry },
            { key: 'check', title: 'Check you have enough', hint: 'In your pantry, but the amount is unknown.', lines: p.checkYouHave }
        ].filter(section => section.lines.length > 0);
    });

    ngOnInit(): void {
        this.load();
        queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('[role=dialog]')?.focus());
    }

    load(): void {
        this.loading.set(true);
        this.error.set('');
        this.mealPlans.getShoppingPreview(this.planId(), this.usePantry).subscribe({
            next: preview => {
                this.preview.set(preview);
                this.loading.set(false);
            },
            error: err => {
                this.error.set(toApiError(err, 'Could not work out the shopping list.').message);
                this.loading.set(false);
            }
        });
    }

    accept(): void {
        this.accepting.set(true);
        this.error.set('');
        this.mealPlans.acceptPlan(this.planId(), { usePantry: this.usePantry, mergeMode: this.replaceList ? 'replace' : 'merge' }).subscribe({
            next: result => {
                this.accepting.set(false);
                this.accepted.emit(result);
            },
            error: err => {
                this.accepting.set(false);
                this.error.set(toApiError(err, 'Could not update your shopping list.').message);
            }
        });
    }

    close(): void {
        if (!this.accepting()) {
            this.closed.emit();
        }
    }
}
