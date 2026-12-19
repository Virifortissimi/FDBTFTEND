import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { cacheStubProvider } from '../../../testing/cache-stub';
import { coachAdjustment } from '../../../testing/coach-fixtures';
import { CoachService } from './coach.service';

describe('CoachService', () => {
    let http: HttpTestingController;
    let service: CoachService;
    const root = 'https://api.test/api/v1/Coach';

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider()]
        });
        http = TestBed.inject(HttpTestingController);
        service = TestBed.inject(CoachService);
    });

    afterEach(() => http.verify());

    it('treats a null weekly review as "none yet"', () => {
        service.loadWeeklyReview().subscribe();
        http.expectOne(`${root}/weekly-review`).flush({ success: true, data: null });
        expect(service.weeklyReview()).toBeNull();
    });

    it('applies, rejects and reverts through their own endpoints and updates the weekly review', () => {
        service.weeklyReview.set(coachAdjustment());
        for (const decision of ['apply', 'reject', 'revert'] as const) {
            service.decide('a1', decision).subscribe();
            const req = http.expectOne(`${root}/adjustments/a1/${decision}`);
            expect(req.request.method).toBe('POST');
            req.flush({ success: true, data: coachAdjustment({ status: decision === 'apply' ? 'applied' : decision === 'reject' ? 'rejected' : 'reverted' }) });
        }
        expect(service.weeklyReview()?.status).toBe('reverted');
    });

    it('sends only the settings that changed', () => {
        service.updateSettings({ mode: 'suggest', healthHold: true }).subscribe();
        const req = http.expectOne(`${root}/settings`);
        expect(req.request.method).toBe('PUT');
        expect(req.request.body).toEqual({ mode: 'suggest', healthHold: true });
        req.flush({ success: true, data: {} });
    });

    it('words deltas and statuses', () => {
        expect(CoachService.deltaLabel(-120)).toBe('−120 kcal');
        expect(CoachService.deltaLabel(80)).toBe('+80 kcal');
        expect(CoachService.deltaLabel(0)).toBe('No change');
        expect(CoachService.statusLabel('auto_applied')).toBe('Applied automatically');
    });
});
