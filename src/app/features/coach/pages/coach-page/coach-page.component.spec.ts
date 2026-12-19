import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../../../../core/api/generated/api-configuration';
import { SeoService } from '../../../../core/services/seo.service';
import { ToastService } from '../../../../core/services/toast.service';
import { cacheStubProvider } from '../../../../../testing/cache-stub';
import { coachAdjustment } from '../../../../../testing/coach-fixtures';
import { CoachPageComponent } from './coach-page.component';

describe('CoachPageComponent', () => {
    let fixture: ComponentFixture<CoachPageComponent>;
    let http: HttpTestingController;
    const root = 'https://api.test/api/v1/Coach';
    const settings = {
        enabled: true, mode: 'suggest', reviewDay: 'monday', reviewHourLocal: 8, pausedUntil: null, healthHold: false,
        goal: 'lose', goalWeightKg: 75, goalRateKgPerWeek: -0.5, planMode: 'suggest', timeZone: 'Africa/Lagos'
    };

    function setup(mode: 'preview' | 'suggest' | 'auto_apply') {
        http.expectOne(r => r.url.endsWith('/users/entitlements')).flush({
            success: true,
            data: { planKey: 'x', features: { adaptiveCoach: { allowed: mode !== 'preview', message: mode === 'preview' ? 'Preview only on your plan.' : null } }, adaptiveCoachMode: mode }
        });
        http.expectOne(`${root}/weekly-review`).flush({ success: true, data: coachAdjustment() });
        http.expectOne(`${root}/settings`).flush({ success: true, data: { ...settings, planMode: mode } });
        if (mode === 'auto_apply') {
            http.expectOne(r => r.url === `${root}/adjustments`).flush({ success: true, data: [coachAdjustment({ status: 'applied' })] });
        }
        fixture.detectChanges();
    }

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [CoachPageComponent],
            providers: [
                provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), provideRouter([]), cacheStubProvider(),
                { provide: SeoService, useValue: { setNoIndex: () => undefined } },
                { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } }
            ]
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(CoachPageComponent);
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('in preview mode, cannot turn reviews on and shows the upgrade note', async () => {
        setup('preview');
        await fixture.whenStable();
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const enabled = el.querySelector<HTMLInputElement>('input[name=enabled]')!;
        expect(enabled.disabled).toBeTrue();
        expect(el.textContent).toContain('Preview only on your plan.');
        expect(el.querySelector('input[value=auto_apply]')).toBeNull();
    });

    it('in suggest mode, auto-apply is offered but disabled', async () => {
        setup('suggest');
        await fixture.whenStable();
        fixture.detectChanges();
        const autoApply = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[value=auto_apply]')!;
        expect(autoApply.disabled).toBeTrue();
    });

    it('signs the goal rate from the goal and sends suggest when auto-apply is not allowed', () => {
        setup('suggest');
        fixture.componentInstance.form!.mode = 'auto_apply';
        fixture.componentInstance.form!.goalRate = 0.75;
        fixture.componentInstance.save();

        const req = http.expectOne(r => r.url === `${root}/settings` && r.method === 'PUT');
        expect(req.request.body.goalRateKgPerWeek).toBe(-0.75);
        expect(req.request.body.mode).toBe('suggest');
        expect(req.request.body.clearPause).toBeTrue();
        req.flush({ success: true, data: settings });
    });

    it('runs a dry-run preview', () => {
        setup('preview');
        fixture.componentInstance.runPreview();
        http.expectOne(`${root}/preview`).flush({
            success: true,
            data: {
                mode: 'preview', currentTargets: coachAdjustment().previousTargets, suggestedTargets: coachAdjustment().newTargets, deltaKcal: -120,
                reasonCodes: [], explanation: 'Lower by 120 kcal.', inputs: coachAdjustment().inputs, disclaimer: 'General guidance, not medical advice.'
            }
        });
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Lower by 120 kcal.');
    });

    it('lists past reviews when the plan includes history', () => {
        setup('auto_apply');
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Week of Dec 14');
    });
});
