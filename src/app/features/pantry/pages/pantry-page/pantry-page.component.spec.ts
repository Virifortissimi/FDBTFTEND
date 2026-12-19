import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../../../../core/api/generated/api-configuration';
import { SeoService } from '../../../../core/services/seo.service';
import { ToastService } from '../../../../core/services/toast.service';
import { cacheStubProvider } from '../../../../../testing/cache-stub';
import { pantryItem } from '../../../../../testing/pantry-fixtures';
import { PantryPageComponent } from './pantry-page.component';

describe('PantryPageComponent', () => {
    let fixture: ComponentFixture<PantryPageComponent>;
    let http: HttpTestingController;
    const root = 'https://api.test/api/v1/Pantry';

    function flushEntitlements(features: Record<string, unknown> = {}) {
        http.expectOne(r => r.url.endsWith('/users/entitlements')).flush({ success: true, data: { planKey: 'free', features } });
    }

    function flushList(data: Record<string, unknown>) {
        http.expectOne(r => r.url === root).flush({
            success: true,
            data: { items: [], itemCount: 0, expiringCount: 0, expiredCount: 0, lowCount: 0, itemLimit: 30, readOnly: false, ...data }
        });
    }

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [PantryPageComponent],
            providers: [
                provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), provideRouter([]), cacheStubProvider(),
                { provide: SeoService, useValue: { setNoIndex: () => undefined } },
                { provide: ToastService, useValue: { success: () => undefined, error: () => undefined, info: () => undefined } }
            ]
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(PantryPageComponent);
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    function text(): string {
        return (fixture.nativeElement as HTMLElement).textContent ?? '';
    }

    it('groups items by category with expiry and low-stock flags in words', () => {
        flushEntitlements();
        flushList({
            itemCount: 2, lowCount: 1, expiringCount: 1,
            items: [
                pantryItem({ id: '1', name: 'Milk', category: 'Dairy', daysToExpiry: 1, isExpiringSoon: true }),
                pantryItem({ id: '2', name: 'Garri', category: 'Grains', isLow: true, isStaple: true })
            ]
        });
        fixture.detectChanges();

        expect(text()).toContain('Dairy');
        expect(text()).toContain('Expires tomorrow');
        expect(text()).toContain('Running low');
        expect(text()).toContain('Staple');
        expect(text()).toContain('2 of 30 items');
    });

    it('turns read-only above the cap and shows the upgrade note from the entitlement', () => {
        flushEntitlements({ pantryInventory: { allowed: false, limit: 30, resetPeriod: 'access', message: 'Upgrade to keep more than 30 items.' } });
        flushList({ itemCount: 31, readOnly: true, items: [pantryItem()] });
        fixture.detectChanges();

        const addButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(b => b.textContent?.trim() === 'Add item')!;
        expect(addButton.disabled).toBeTrue();
        expect(text()).toContain('Upgrade to keep more than 30 items.');
        expect(text()).toContain('See plans');
    });

    it('parses bulk lines into names and amounts', () => {
        flushEntitlements();
        flushList({});
        expect(PantryPageComponent.parseBulk('Rice, 2 kg\n\n Garri \nPalm oil, 1 l')).toEqual([
            { name: 'Rice', quantity: '2 kg' },
            { name: 'Garri', quantity: null },
            { name: 'Palm oil', quantity: '1 l' }
        ]);
    });

    it('loads the history and words the reasons', () => {
        flushEntitlements();
        flushList({ itemCount: 1, items: [pantryItem()] });
        fixture.componentInstance.setView('history');
        http.expectOne(r => r.url === `${root}/transactions`).flush({
            success: true,
            data: [{ id: 't1', pantryItemId: 'p1', ingredientKey: 'rice', deltaValue: -0.5, unit: 'kg', reason: 'meal_cooked', sourceRef: null, createdAt: '2026-12-19T10:00:00Z' }]
        });
        fixture.detectChanges();

        expect(text()).toContain('Rice');
        expect(text()).toContain('−0.5 kg');
        expect(text()).toContain('Used in a planned meal');
    });

    it('saves a setting and rolls it back on failure', () => {
        flushEntitlements();
        flushList({});
        fixture.componentInstance.setView('settings');
        http.expectOne(`${root}/settings`).flush({ success: true, data: { autoAddFromShopping: true, autoDecrementOnCook: true, expiryAlertDays: 2, preferPantryInPlans: true } });

        fixture.componentInstance.saveSetting({ autoAddFromShopping: false });
        expect(fixture.componentInstance.settings()?.autoAddFromShopping).toBeFalse();
        http.expectOne(r => r.url === `${root}/settings` && r.method === 'PUT').flush({}, { status: 500, statusText: 'Error' });
        expect(fixture.componentInstance.settings()?.autoAddFromShopping).toBeTrue();
    });
});
