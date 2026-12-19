export interface Toast {
    id: number;
    message: string;
    type: 'success' | 'error' | 'info' | 'warning';
    duration?: number;
    /** An optional button, such as Undo. Running it dismisses the toast. */
    action?: { label: string; run: () => void };
}
