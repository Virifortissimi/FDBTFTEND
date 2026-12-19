import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { cacheStubProvider } from '../../../testing/cache-stub';
import { environment } from '../../../environments/environment';
import { EntitlementService } from './entitlement.service';

describe('EntitlementService product-loop entitlements', () => {
    let http: HttpTestingController;
    let service: EntitlementService;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), cacheStubProvider()] });
        http = TestBed.inject(HttpTestingController);
        service = TestBed.inject(EntitlementService);
    });

    afterEach(() => http.verify());

    it('reads the pantry and coach entitlements from the compact shape', () => {
        service.fetchEntitlements().subscribe();
        http.expectOne(`${environment.apiUrl}/users/entitlements`).flush({
            success: true,
            data: {
                planKey: 'free',
                planName: 'Free',
                features: {
                    pantryInventory: { allowed: true, unlimited: false, limit: 30, used: 0, remaining: null, resetPeriod: 'access', message: null },
                    pantryAwarePlanning: { allowed: false, unlimited: false, message: 'Pantry-aware meal plans are available on paid plans.' },
                    pantryAlerts: { allowed: false, unlimited: false, message: 'Alerts are on paid plans.' },
                    adaptiveCoach: { allowed: false, unlimited: false, message: 'Preview only.' }
                },
                adaptiveCoachMode: 'preview'
            }
        });

        const e = service.entitlements()!;
        expect(e.pantryInventory.allowed).toBeTrue();
        expect(e.pantryInventory.maxAccessibleCount).toBe(30);
        expect(e.pantryAwarePlanning.allowed).toBeFalse();
        expect(e.pantryAwarePlanning.message).toContain('paid plans');
        expect(e.pantryAlerts.allowed).toBeFalse();
        expect(e.adaptiveCoach.allowed).toBeFalse();
        expect(e.adaptiveCoachMode).toBe('preview');
    });

    it('keeps the intelligence features off and the coach in preview when an older server omits them', () => {
        service.fetchEntitlements().subscribe();
        http.expectOne(`${environment.apiUrl}/users/entitlements`).flush({ success: true, data: { planKey: 'pro', features: {} } });

        const e = service.entitlements()!;
        expect(e.pantryInventory.allowed).toBeTrue();
        expect(e.pantryAwarePlanning.allowed).toBeFalse();
        expect(e.adaptiveCoachMode).toBe('preview');
    });

    it('accepts suggest and auto_apply coach modes', () => {
        service.fetchEntitlements().subscribe();
        http.expectOne(`${environment.apiUrl}/users/entitlements`).flush({
            success: true,
            data: { planKey: 'coach', features: { adaptiveCoach: { allowed: true, unlimited: true } }, adaptiveCoachMode: 'auto_apply' }
        });
        expect(service.entitlements()!.adaptiveCoachMode).toBe('auto_apply');
        expect(service.entitlements()!.adaptiveCoach.allowed).toBeTrue();
    });
});
