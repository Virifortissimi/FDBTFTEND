import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { cacheStubProvider } from '../../../testing/cache-stub';
import { ShoppingListService } from './shopping-list.service';

describe('ShoppingListService', () => {
    let http: HttpTestingController;
    let service: ShoppingListService;
    const root = 'https://api.test/api/v1/ShoppingList';

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider()]
        });
        http = TestBed.inject(HttpTestingController);
        service = TestBed.inject(ShoppingListService);
    });

    afterEach(() => http.verify());

    it('loads the latest list through the generated client', () => {
        service.getLatest().subscribe();
        http.expectOne(`${root}/latest`).flush({
            success: true,
            data: { id: 'l1', generatedAt: '2026-12-19T00:00:00Z', items: [{ id: 'i1', name: 'Rice', quantity: '1 kg', category: 'Pantry', isChecked: false }] }
        });

        expect(service.currentList()?.items[0].name).toBe('Rice');
    });

    it('toggles an item and keeps the server list', () => {
        service.toggleItem('i1').subscribe();
        const req = http.expectOne(`${root}/items/i1/toggle`);
        expect(req.request.method).toBe('PUT');
        req.flush({ success: true, data: { id: 'l1', items: [{ id: 'i1', name: 'Rice', quantity: '1 kg', category: 'Pantry', isChecked: true }] } });

        expect(service.currentList()?.items[0].isChecked).toBeTrue();
    });

    it('rolls back an optimistic add when the server fails', () => {
        service.addItem({ name: 'Milk', quantity: '1 l', category: 'Dairy' }).subscribe({ error: () => undefined });
        expect(service.currentList()?.items.length).toBe(1);

        http.expectOne(`${root}/items`).flush({ success: false }, { status: 500, statusText: 'Error' });
        expect(service.currentList()).toBeNull();
    });
});

describe('ShoppingListService pantry loop', () => {
    let http: HttpTestingController;
    let service: ShoppingListService;
    const root = 'https://api.test/api/v1/ShoppingList';

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider()]
        });
        http = TestBed.inject(HttpTestingController);
        service = TestBed.inject(ShoppingListService);
    });

    afterEach(() => http.verify());

    it('reads the pantry change from a toggle', () => {
        let change: unknown;
        service.toggleItem('i1').subscribe(res => (change = ShoppingListService.pantryChangeOf(res)));
        http.expectOne(`${root}/items/i1/toggle`).flush({
            success: true,
            data: { id: 'l1', items: [], pantryChange: { action: 'added', pantryItemId: 'p1', name: 'Rice', quantityValue: 1, unit: 'kg' } }
        });
        expect((change as any).action).toBe('added');
    });

    it('completes the list', () => {
        service.complete().subscribe();
        const req = http.expectOne(`${root}/complete`);
        expect(req.request.method).toBe('POST');
        req.flush({ success: true, data: { id: 'l1', status: 'completed', items: [{ id: 'i1', name: 'Rice', quantity: '1 kg', category: 'Pantry', isChecked: true, movedToPantryAt: '2026-12-19T10:00:00Z' }] } });

        expect(service.currentList()?.status).toBe('completed');
        expect(service.currentList()?.items[0].movedToPantryAt).toBeTruthy();
    });
});
