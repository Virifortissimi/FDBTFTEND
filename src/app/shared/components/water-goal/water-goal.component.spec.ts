import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../../../core/api/generated/api-configuration';
import { ToastService } from '../../../core/services/toast.service';
import { cacheStubProvider } from '../../../../testing/cache-stub';
import { WaterGoalComponent } from './water-goal.component';
import { WaterGoalService } from '../../../core/services/water-goal.service';

describe('WaterGoalComponent', () => {
    let fixture: ComponentFixture<WaterGoalComponent>;
    let http: HttpTestingController;
    const url = 'https://api.test/api/v1/Nutrition/water-goal';

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [WaterGoalComponent],
            providers: [
                provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider(),
                { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } }
            ]
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(WaterGoalComponent);
        fixture.componentRef.setInput('consumedMl', 1200);
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    function text(): string {
        return (fixture.nativeElement as HTMLElement).textContent ?? '';
    }

    it('shows the target from the API with its source', () => {
        http.expectOne(url).flush({ success: true, data: { waterMl: 2400, source: 'weight', customMl: null } });
        fixture.detectChanges();

        expect(text()).toContain('1.2 L');
        expect(text()).toContain('2.4 L');
        expect(text()).toContain('Calculated from your weight');
    });

    it('saves a target the user sets, in ml', () => {
        http.expectOne(url).flush({ success: true, data: { waterMl: 2400, source: 'weight', customMl: null } });
        fixture.detectChanges();

        fixture.componentInstance.startEdit();
        fixture.componentInstance.draftLitres = 3;
        fixture.componentInstance.save();

        const req = http.expectOne(r => r.url === url && r.method === 'PUT');
        expect(req.request.body).toEqual({ waterMl: 3000 });
        req.flush({ success: true, data: { waterMl: 3000, source: 'custom', customMl: 3000 } });
        fixture.detectChanges();

        expect(TestBed.inject(WaterGoalService).goal()?.source).toBe('custom');
        expect(text()).toContain('Set by you');
    });

    it('rejects a target outside the allowed range without calling the API', () => {
        http.expectOne(url).flush({ success: true, data: { waterMl: 2400, source: 'weight', customMl: null } });
        fixture.componentInstance.startEdit();
        fixture.componentInstance.draftLitres = 12;
        fixture.componentInstance.save();

        expect(fixture.componentInstance.error()).toContain('between 0.5 and 8');
    });

    it('goes back to the calculated target', () => {
        http.expectOne(url).flush({ success: true, data: { waterMl: 3000, source: 'custom', customMl: 3000 } });
        fixture.componentInstance.reset();

        const req = http.expectOne(r => r.url === url && r.method === 'PUT');
        expect(req.request.body).toEqual({ waterMl: null });
        req.flush({ success: true, data: { waterMl: 2400, source: 'weight', customMl: null } });
    });
});
