import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../../../core/api/generated/api-configuration';
import { ToastService } from '../../../core/services/toast.service';
import { cacheStubProvider } from '../../../../testing/cache-stub';
import { coachAdjustment } from '../../../../testing/coach-fixtures';
import { CoachReviewCardComponent } from './coach-review-card.component';

describe('CoachReviewCardComponent', () => {
    let fixture: ComponentFixture<CoachReviewCardComponent>;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [CoachReviewCardComponent],
            providers: [
                provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), provideRouter([]), cacheStubProvider(),
                { provide: ToastService, useValue: { success: () => undefined } }
            ]
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(CoachReviewCardComponent);
    });

    afterEach(() => http.verify());

    function render(inputs: Record<string, unknown>) {
        for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    function buttons(el: HTMLElement): string[] {
        return Array.from(el.querySelectorAll('button')).map(b => b.textContent!.trim());
    }

    it('shows the explanation, the safety note and Apply / Keep in suggest mode', () => {
        const el = render({ review: coachAdjustment(), mode: 'suggest' });
        expect(el.textContent).toContain('−120 kcal a day');
        expect(el.textContent).toContain('We suggest lowering your target');
        expect(el.textContent).toContain('not medical advice');
        expect(buttons(el)).toEqual(['Apply', 'Keep my targets']);
    });

    it('offers no decisions in preview mode and shows the upgrade note', () => {
        const el = render({ review: coachAdjustment(), mode: 'preview', upgradeMessage: 'The adaptive coach is available on paid plans.' });
        expect(buttons(el)).toEqual([]);
        expect(el.textContent).toContain('The adaptive coach is available on paid plans.');
    });

    it('offers undo only where the plan includes revert', () => {
        const applied = coachAdjustment({ status: 'auto_applied', canApply: false, canRevert: true });
        expect(buttons(render({ review: applied, mode: 'suggest' }))).toEqual([]);
        expect(buttons(render({ review: applied, mode: 'auto_apply' }))).toEqual(['Undo this change']);
    });

    it('applies and emits the updated review', () => {
        render({ review: coachAdjustment(), mode: 'suggest' });
        let status = '';
        fixture.componentInstance.decided.subscribe(r => (status = r.status));
        fixture.componentInstance.decide('apply');
        http.expectOne('https://api.test/api/v1/Coach/adjustments/a1/apply').flush({ success: true, data: coachAdjustment({ status: 'applied', canApply: false }) });
        expect(status).toBe('applied');
    });

    it('shows the server message when a decision is refused', () => {
        render({ review: coachAdjustment(), mode: 'suggest' });
        fixture.componentInstance.decide('apply');
        http.expectOne(r => r.url.endsWith('/apply')).flush({ success: false, errors: ['This review is no longer waiting for a decision.'] }, { status: 409, statusText: 'Conflict' });
        expect(fixture.componentInstance.error()).toBe('This review is no longer waiting for a decision.');
    });
});
