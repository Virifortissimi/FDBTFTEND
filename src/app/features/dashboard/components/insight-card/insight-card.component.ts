import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DashboardInsight, InsightAction } from '../../../../core/services/insight.service';

@Component({
    selector: 'app-dashboard-insight-card',
    imports: [CommonModule, RouterModule],
    template: `
    <article class="insight-card">
      <p class="insight-card__message">{{ insight.message }}</p>
      <div class="insight-card__actions">
        <a
          *ngFor="let action of parsedActions"
          [routerLink]="action.routerLink"
          class="btn-green btn-sm">
          {{ action.label }}
        </a>
        <button type="button" (click)="onDismiss.emit(insight.id)" class="btn-outline btn-sm">
          Dismiss
        </button>
      </div>
    </article>
  `,
    styles: [`
    :host { display: block; }
    .insight-card {
      display: grid;
      gap: 0.75rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--border-subtle);
      border-left: 3px solid var(--accent);
      border-radius: var(--radius);
      background: var(--surface-base);
    }
    .insight-card__message {
      margin: 0;
      color: var(--ink-primary);
      font-size: 0.9375rem;
      font-weight: 500;
    }
    .insight-card__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `]
})
export class DashboardInsightCardComponent {
  @Input({ required: true }) insight!: DashboardInsight;
  @Output() onDismiss = new EventEmitter<string>();

  get parsedActions(): InsightAction[] {
    return Array.isArray(this.insight.actions) ? this.insight.actions : [];
  }
}
