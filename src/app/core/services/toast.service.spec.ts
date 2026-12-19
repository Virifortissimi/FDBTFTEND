import { ToastService } from './toast.service';

describe('ToastService actions', () => {
    it('runs the action once and removes the toast', () => {
        const service = new ToastService();
        let toasts: any[] = [];
        service.toasts$.subscribe(t => (toasts = t));
        let ran = 0;

        service.action('Moved to pantry.', 'Undo', () => ran++, 'success', 0);
        expect(toasts.length).toBe(1);
        expect(toasts[0].action.label).toBe('Undo');

        service.runAction(toasts[0]);
        expect(ran).toBe(1);
        expect(toasts.length).toBe(0);
    });
});
