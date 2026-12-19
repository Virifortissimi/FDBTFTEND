import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { cacheStubProvider } from '../../../testing/cache-stub';
import { NutritionService } from './nutrition.service';

describe('NutritionService', () => {
    let http: HttpTestingController;
    let service: NutritionService;
    const root = 'https://api.test/api/v1/Nutrition';

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider()]
        });
        http = TestBed.inject(HttpTestingController);
        service = TestBed.inject(NutritionService);
    });

    afterEach(() => http.verify());

    function flushToday(entries: unknown[] = []) {
        http.expectOne(`${root}/today`).flush({
            success: true,
            data: { entries, goals: { calories: 2000, protein: 120, carbs: 200, fat: 60 }, strava: null }
        });
    }

    it('maps today\'s entries and goals', () => {
        service.getTodayData().subscribe();
        flushToday([{ id: 'a', name: 'Oats', type: 'meal', calories: 300, protein: 10, carbs: 50, fat: 5 }]);

        expect(service.todayLogs()[0].name).toBe('Oats');
        expect(service.goals()?.calories).toBe(2000);
    });

    it('sends the photo estimate id as the idempotency key', () => {
        service.logPhotoMeal({ name: 'Rice', type: 'lunch', calories: 400, protein: 8, carbs: 80, fat: 4 }, 'est-1').subscribe();

        const req = http.expectOne(`${root}/log`);
        expect(req.request.headers.get('Idempotency-Key')).toBe('photo:est-1');
        expect(req.request.body.source).toBe('photo_ai');
        req.flush({ success: true, data: {} });
        flushToday();
    });

    it('restores the logs when a delete fails', () => {
        service.todayLogs.set([{ id: 'a', name: 'Oats', type: 'meal', time: '', calories: 1, protein: 0, carbs: 0, fat: 0 }]);
        service.deleteLog('a').subscribe({ error: () => undefined });
        expect(service.todayLogs().length).toBe(0);

        http.expectOne(`${root}/log/a`).flush({}, { status: 500, statusText: 'Error' });
        expect(service.todayLogs().length).toBe(1);
    });
});
