import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Toast } from '../models/toast.model';

@Injectable({
    providedIn: 'root'
})
export class ToastService {
    private toasts: Toast[] = [];
    private toastsSubject = new BehaviorSubject<Toast[]>([]);
    toasts$ = this.toastsSubject.asObservable();
    private nextId = 0;

    show(message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info', duration: number = 5000, action?: Toast['action']) {
        const normalizedMessage = this.normalizeMessage(message, type);
        const id = this.nextId++;
        const toast: Toast = { id, message: normalizedMessage, type, duration, action };
        this.toasts.push(toast);
        this.toastsSubject.next([...this.toasts]);

        if (duration > 0) {
            setTimeout(() => this.remove(id), duration);
        }
    }

    /** A toast with one button (for example "Undo"). It stays a little longer so the button can be reached. */
    action(message: string, label: string, run: () => void, type: 'success' | 'info' = 'success', duration = 8000) {
        this.show(message, type, duration, { label, run });
    }

    runAction(toast: Toast) {
        this.remove(toast.id);
        toast.action?.run();
    }

    success(message: string, duration?: number) {
        this.show(message, 'success', duration);
    }

    error(message: string, duration?: number) {
        this.show(message, 'error', duration);
    }

    info(message: string, duration?: number) {
        this.show(message, 'info', duration);
    }

    warning(message: string, duration?: number) {
        this.show(message, 'warning', duration);
    }

    remove(id: number) {
        this.toasts = this.toasts.filter(t => t.id !== id);
        this.toastsSubject.next([...this.toasts]);
    }

    private normalizeMessage(message: string, type: 'success' | 'error' | 'info' | 'warning'): string {
        const normalized = (message ?? '').toString().trim();
        if (normalized) {
            if (type === 'error' && this.isRawHttpFailureMessage(normalized)) {
                return 'The request is taking longer than expected. Please try again shortly.';
            }

            return normalized;
        }

        if (type === 'success') {
            return 'Action completed successfully.';
        }

        if (type === 'error') {
            return 'An unexpected error occurred.';
        }

        if (type === 'warning') {
            return 'Please check your input and try again.';
        }

        return 'Action completed.';
    }

    private isRawHttpFailureMessage(message: string): boolean {
        const normalized = message.toLowerCase();
        return normalized.startsWith('http failure response')
            || normalized.includes('gateway timeout');
    }
}
