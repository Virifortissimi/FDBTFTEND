import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../../../../core/api/generated/api-configuration';
import { cacheStubProvider } from '../../../../../testing/cache-stub';
import { ShoppingPreviewDialogComponent } from './shopping-preview-dialog.component';

describe('ShoppingPreviewDialogComponent', () => {
    let fixture: ComponentFixture<ShoppingPreviewDialogComponent>;
    let http: HttpTestingController;
    const planId = '11111111-1111-1111-1111-111111111111';
    const line = (name: string) => ({ ingredientKey: name, name, category: 'Produce', quantityValue: 1, unit: null, quantity: '1', plannedQuantityValue: 1, pantryCoveredValue: null, existingItemId: null, forMeals: ['Egusi'] });
    const preview = { mealPlanId: planId, usedPantry: true, toAdd: [line('Onion')], toIncrease: [], coveredByPantry: [line('Rice')], checkYouHave: [], unparsed: ['a pinch of love'] };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [ShoppingPreviewDialogComponent],
            providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider()]
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(ShoppingPreviewDialogComponent);
        fixture.componentRef.setInput('planId', planId);
        fixture.componentRef.setInput('planStatus', 'draft');
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('lists what would be added, what the pantry covers and what could not be read', () => {
        http.expectOne(r => r.url.endsWith('/shopping-preview')).flush({ success: true, data: preview });
        fixture.detectChanges();
        const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

        expect(text).toContain('Accept this plan');
        expect(text).toContain('New items');
        expect(text).toContain('Onion');
        expect(text).toContain('In your pantry');
        expect(text).toContain('For: Egusi');
        expect(text).toContain("Couldn't read");
    });

    it('accepts with the chosen options and emits the result', () => {
        http.expectOne(r => r.url.endsWith('/shopping-preview')).flush({ success: true, data: preview });
        let emitted = false;
        fixture.componentInstance.accepted.subscribe(() => (emitted = true));
        fixture.componentInstance.replaceList = true;
        fixture.componentInstance.accept();

        const req = http.expectOne(r => r.url.endsWith(`/${planId}/accept`));
        expect(req.request.body).toEqual({ usePantry: true, mergeMode: 'replace' });
        req.flush({ success: true, data: { plan: { status: 'accepted' }, shoppingList: { id: 'l1', items: [] }, diff: preview } });
        expect(emitted).toBeTrue();
    });

    it('shows the server error when the preview fails', () => {
        http.expectOne(r => r.url.endsWith('/shopping-preview')).flush({ success: false, errors: ['Plan not found.'] }, { status: 404, statusText: 'Not Found' });
        fixture.detectChanges();
        expect(fixture.componentInstance.error()).toBe('Plan not found.');
    });
});
