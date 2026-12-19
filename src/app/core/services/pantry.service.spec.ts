import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { cacheStubProvider } from '../../../testing/cache-stub';
import { PantryService } from './pantry.service';
import { pantryItem } from '../../../testing/pantry-fixtures';
import { ShoppingListService } from './shopping-list.service';


describe('PantryService', () => {
    let http: HttpTestingController;
    let service: PantryService;
    const root = 'https://api.test/api/v1/Pantry';

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider()]
        });
        http = TestBed.inject(HttpTestingController);
        service = TestBed.inject(PantryService);
    });

    afterEach(() => http.verify());

    it('lists with a filter and keeps the full list for counts', () => {
        service.list('low').subscribe();
        const req = http.expectOne(r => r.url === root);
        expect(req.request.params.get('filter')).toBe('low');
        req.flush({ success: true, data: { items: [], itemCount: 0, expiringCount: 0, expiredCount: 0, lowCount: 0, itemLimit: 30, readOnly: false } });
        expect(service.pantry()).toBeNull();

        service.list().subscribe();
        http.expectOne(r => r.url === root).flush({ success: true, data: { items: [pantryItem()], itemCount: 1, expiringCount: 0, expiredCount: 0, lowCount: 0, itemLimit: 30, readOnly: false } });
        expect(service.pantry()?.itemCount).toBe(1);
    });

    it('adjusts with used for decreases and manual for increases', () => {
        service.adjust('p1', -0.5, 'kg').subscribe();
        const down = http.expectOne(`${root}/items/p1/adjust`);
        expect(down.request.body).toEqual({ deltaValue: -0.5, unit: 'kg', reason: 'used' });
        down.flush({ success: true, data: pantryItem({ quantityValue: 1.5 }) });

        service.adjust('p1', 1, null).subscribe();
        const up = http.expectOne(`${root}/items/p1/adjust`);
        expect(up.request.body.reason).toBe('manual');
        up.flush({ success: true, data: pantryItem() });
    });

    it('bulk adds as a manual source', () => {
        service.addMany([{ name: 'Eggs', quantity: '12' }]).subscribe();
        const req = http.expectOne(`${root}/items/bulk`);
        expect(req.request.body).toEqual({ items: [{ name: 'Eggs', quantity: '12' }], source: 'manual' });
        req.flush({ success: true, data: [pantryItem({ name: 'Eggs' })] });
    });

    it('deletes with a reason', () => {
        service.remove('p1', 'discarded').subscribe();
        const req = http.expectOne(r => r.url === `${root}/items/p1`);
        expect(req.request.method).toBe('DELETE');
        expect(req.request.params.get('reason')).toBe('discarded');
        req.flush({ success: true, data: 'ok' });
    });

    it('puts low items on the shopping list and shows the new list', () => {
        service.lowToShopping().subscribe();
        http.expectOne(`${root}/low-to-shopping`).flush({
            success: true,
            data: { added: 1, addedNames: ['Garri'], shoppingList: { id: 'l1', items: [{ id: 'i1', name: 'Garri', quantity: '1', category: 'Pantry', isChecked: false, source: 'pantry_low' }] } }
        });
        expect(TestBed.inject(ShoppingListService).currentList()?.items[0].source).toBe('pantry_low');
    });

    it('groups by category with Other last', () => {
        const groups = PantryService.group([pantryItem({ id: '1', category: 'Other', name: 'Z' }), pantryItem({ id: '2', category: 'Dairy', name: 'Milk' }), pantryItem({ id: '3', category: '', name: 'A' })]);
        expect(groups.map(g => g.name)).toEqual(['Dairy', 'Other']);
        expect(groups[1].items.map(i => i.name)).toEqual(['A', 'Z']);
    });

    it('words expiry and pairs each colour with text', () => {
        expect(PantryService.expiryLabel({ daysToExpiry: -1, isExpired: true })).toBe('Expired');
        expect(PantryService.expiryLabel({ daysToExpiry: 0, isExpired: false })).toBe('Expires today');
        expect(PantryService.expiryLabel({ daysToExpiry: 1, isExpired: false })).toBe('Expires tomorrow');
        expect(PantryService.expiryLabel({ daysToExpiry: 3, isExpired: false })).toBe('Expires in 3 days');
        expect(PantryService.expiryLabel({ daysToExpiry: 20, isExpired: false })).toBe('');
        expect(PantryService.expiryTone({ daysToExpiry: 1, isExpired: false })).toBe('error');
        expect(PantryService.expiryTone({ daysToExpiry: 3, isExpired: false })).toBe('warning');
        expect(PantryService.expiryTone({ daysToExpiry: 6, isExpired: false })).toBe('neutral');
    });
});
