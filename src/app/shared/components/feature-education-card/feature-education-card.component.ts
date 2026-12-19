import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
    selector: 'app-feature-education-card',
    imports: [CommonModule],
    template: `
    <div class="card flex items-start justify-between gap-4" style="background: var(--accent-tint); border-color: var(--green-100);">
      <div class="space-y-1">
        <h3 class="type-title" style="font-size: 1rem;">{{ title }}</h3>
        <p class="type-body-s" style="max-width: 36rem;">{{ description }}</p>
      </div>
      <button type="button" (click)="onDismiss.emit()" aria-label="Dismiss"
              class="btn-ghost" style="padding: 0.375rem;">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
        </svg>
      </button>
    </div>
  `
})
export class FeatureEducationCardComponent {
    @Input({ required: true }) title!: string;
    @Input({ required: true }) description!: string;
    @Input() icon = '';
    @Output() onDismiss = new EventEmitter<void>();
}
