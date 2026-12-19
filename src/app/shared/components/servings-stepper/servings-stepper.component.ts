import { Component, EventEmitter, Input, Output, input } from '@angular/core';

let nextId = 0;

/** A servings picker in 0.5 steps: − / + buttons and a number field, all keyboard reachable. */
@Component({
    selector: 'app-servings-stepper',
    template: `
        <div class="stepper">
            <label class="stepper__label" [for]="inputId">{{ label() }}</label>
            <div class="stepper__row">
                <button type="button" class="stepper__btn" (click)="change(-step())" [disabled]="disabled() || value <= min()"
                    [attr.aria-label]="'Fewer ' + label().toLowerCase()">−</button>
                <input [id]="inputId" class="form-input stepper__input" type="number" inputmode="decimal"
                    [min]="min()" [max]="max()" [step]="step()" [value]="value" [disabled]="disabled()"
                    (change)="set($any($event.target).value)">
                <button type="button" class="stepper__btn" (click)="change(step())" [disabled]="disabled() || value >= max()"
                    [attr.aria-label]="'More ' + label().toLowerCase()">+</button>
            </div>
        </div>
    `,
    styles: [`
        .stepper { display: flex; flex-direction: column; gap: 0.375rem; }
        .stepper__label { font-size: 0.8125rem; font-weight: 600; color: var(--ink-primary); }
        .stepper__row { display: flex; align-items: center; gap: 0.375rem; }
        .stepper__btn { width: 2.25rem; height: 2.25rem; border: 1px solid var(--border-default); border-radius: var(--radius); background: var(--surface-base); color: var(--ink-primary); font-size: 1.125rem; cursor: pointer; }
        .stepper__btn:hover:not(:disabled) { background: var(--surface-hover); }
        .stepper__btn:disabled { opacity: 0.45; cursor: default; }
        .stepper__btn:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
        .stepper__input { width: 4.5rem; height: 2.25rem; text-align: center; }
    `]
})
export class ServingsStepperComponent {
    // Plain @Input/@Output (not model()) keeps extra Angular runtime out of the shared initial chunk.
    @Input() value = 1;
    @Output() readonly valueChange = new EventEmitter<number>();
    readonly label = input('Servings');
    readonly min = input(0.5);
    readonly max = input(10);
    readonly step = input(0.5);
    readonly disabled = input(false);
    readonly inputId = `servings-${nextId++}`;

    change(delta: number): void {
        this.set(this.value + delta);
    }

    set(raw: unknown): void {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) {
            return;
        }
        const stepped = Math.round(parsed / this.step()) * this.step();
        this.value = Math.min(this.max(), Math.max(this.min(), Math.round(stepped * 100) / 100));
        this.valueChange.emit(this.value);
    }
}
