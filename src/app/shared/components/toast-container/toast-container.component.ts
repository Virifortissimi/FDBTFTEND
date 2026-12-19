import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { animate, style, transition, trigger } from '@angular/animations';
import { ToastService } from '../../../core/services/toast.service';

@Component({
    selector: 'fb-toast-container',
    imports: [CommonModule],
    template: `
    <div class="toast-container" role="status" aria-live="polite">
      @for (toast of toastService.toasts$ | async; track toast.id) {
        <div class="toast" [class]="toast.type" @slideIn>
          <div class="toast-content">
            <span class="toast-message">{{ toast.message }}</span>
          </div>
          @if (toast.action) {
            <button type="button" class="toast-action" (click)="toastService.runAction(toast)">{{ toast.action.label }}</button>
          }
          <button type="button" class="toast-close" aria-label="Dismiss" (click)="toastService.remove(toast.id)">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
        </div>
      }
    </div>
  `,
    styles: [`
    .toast-container {
      position: fixed;
      top: 1.5rem;
      right: 1.5rem;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      pointer-events: none;
    }

    .toast {
      pointer-events: auto;
      min-width: 300px;
      max-width: 450px;
      padding: 1rem;
      border-radius: var(--radius);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      box-shadow: var(--shadow-overlay);
      background: var(--surface-base);
      border: 1px solid var(--border-subtle);
      border-left-width: 3px;
      color: var(--ink-primary);
    }

    .toast.success { border-left-color: var(--color-success); }
    .toast.error { border-left-color: var(--color-error); }
    .toast.info { border-left-color: var(--color-info); }
    .toast.warning { border-left-color: var(--color-warning); }

    .toast-content {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .toast-message {
      font-weight: 500;
      font-size: 0.875rem;
    }

    .toast-action {
      margin-left: auto;
      background: transparent;
      border: 1px solid var(--border-default);
      border-radius: var(--radius);
      color: var(--ink-primary);
      font: inherit;
      font-size: 0.8125rem;
      font-weight: 600;
      padding: 0.25rem 0.625rem;
      cursor: pointer;
    }

    .toast-action:hover { background: var(--surface-hover); }
    .toast-action:focus-visible, .toast-close:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }

    .toast-close {
      background: transparent;
      border: none;
      color: var(--ink-secondary);
      cursor: pointer;
      padding: 0.25rem;
      border-radius: var(--radius);
      transition: all 0.2s;
    }

    .toast-close:hover {
      background: var(--surface-hover);
      color: var(--ink-primary);
    }
  `],
    animations: [
        trigger('slideIn', [
            transition(':enter', [
                style({ transform: 'translateX(100%)', opacity: 0 }),
                animate('300ms cubic-bezier(0.23, 1, 0.32, 1)', style({ transform: 'translateX(0)', opacity: 1 }))
            ]),
            transition(':leave', [
                animate('200ms ease-in', style({ transform: 'translateX(100%)', opacity: 0 }))
            ])
        ])
    ]
})
export class ToastContainerComponent {
    toastService = inject(ToastService);
}
