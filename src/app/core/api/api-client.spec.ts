import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { ApiClient, apiRootUrl } from './api-client';
import { provideApiConfiguration } from './generated/api-configuration';
import { pantryList } from './generated/fn/pantry/pantry-list';
import { ApiError, toApiError, unwrap } from './unwrap';

describe('apiRootUrl', () => {
    it('drops the /api/v1 suffix the generated paths already carry', () => {
        expect(apiRootUrl('https://api.example.com/api/v1')).toBe('https://api.example.com');
        expect(apiRootUrl('https://api.example.com/api/v1/')).toBe('https://api.example.com');
        expect(apiRootUrl('/api/v1')).toBe('');
    });
});

describe('ApiClient', () => {
    let http: HttpTestingController;
    let api: ApiClient;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test')]
        });
        http = TestBed.inject(HttpTestingController);
        api = TestBed.inject(ApiClient);
    });

    afterEach(() => http.verify());

    it('calls a generated function against the configured root and returns the body', () => {
        let body: unknown;
        api.call(pantryList, { filter: 'low' }).subscribe(res => (body = res));

        const req = http.expectOne(r => r.url === 'https://api.test/api/v1/Pantry');
        expect(req.request.params.get('filter')).toBe('low');
        req.flush({ success: true, data: { items: [] } });

        expect(body).toEqual({ success: true, data: { items: [] } });
    });
});

describe('unwrap and toApiError', () => {
    it('returns envelope data', () => {
        let data: unknown;
        of({ success: true, data: 42 }).pipe(unwrap<number>()).subscribe(d => (data = d));
        expect(data).toBe(42);
    });

    it('turns success: false into an ApiError', () => {
        let error: unknown;
        of({ success: false, data: null, errors: ['Nope'] } as any).pipe(unwrap()).subscribe({ error: e => (error = e) });
        expect(error instanceof ApiError).toBeTrue();
        expect((error as ApiError).message).toBe('Nope');
    });

    it('reads the message and entitlement meta from an error envelope', () => {
        const error = toApiError(new HttpErrorResponse({
            status: 403,
            error: { success: false, errors: ['Free keeps 30 items.'], meta: { feature: 'pantryInventory', planKey: 'free' } }
        }));
        expect(error.message).toBe('Free keeps 30 items.');
        expect(error.isEntitlementBlock).toBeTrue();
        expect(error.meta?.feature).toBe('pantryInventory');
    });

    it('falls back to a plain message', () => {
        let error: ApiError | undefined;
        throwError(() => new HttpErrorResponse({ status: 500 })).subscribe({ error: e => (error = toApiError(e, 'Failed.')) });
        expect(error?.message).toBe('Failed.');
        expect(error?.isEntitlementBlock).toBeFalse();
    });
});
