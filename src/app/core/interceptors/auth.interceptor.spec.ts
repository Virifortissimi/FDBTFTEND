import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';

import { authInterceptor, isFoodbotApiRequest, SW_BYPASS_HEADER } from './auth.interceptor';
import { AuthService } from '../services/auth.service';
import { environment } from '../../../environments/environment';

const settle = () => new Promise<void>(resolve => setTimeout(resolve));

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let ensureValidToken: jasmine.Spy;

  beforeEach(() => {
    ensureValidToken = jasmine.createSpy('ensureValidToken').and.resolveTo('header.payload.signature');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { ensureValidToken, refreshSession: () => Promise.resolve(null), signOut: () => Promise.resolve() } }
      ]
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('adds the token, and keeps the response out of the service worker cache, for API calls', async () => {
    const url = `${environment.apiUrl}/recipes/favorites`;
    const response = firstValueFrom(http.get(url));
    await settle();

    const request = httpMock.expectOne(url);
    expect(request.request.headers.get('Authorization')).toBe('Bearer header.payload.signature');
    expect(request.request.headers.get(SW_BYPASS_HEADER)).toBe('true');
    request.flush({});
    await response;
  });

  it('never sends the token to another host and does not refresh for it', async () => {
    const url = 'https://thirdparty.example/data.json';
    const response = firstValueFrom(http.get(url));

    const request = httpMock.expectOne(url);
    expect(request.request.headers.has('Authorization')).toBeFalse();
    expect(ensureValidToken).not.toHaveBeenCalled();
    request.flush({});
    await response;
  });

  it('matches only the API base, not a host that starts the same way', () => {
    expect(isFoodbotApiRequest('https://api.foodbot.test/api/v1/recipes', 'https://api.foodbot.test/api/v1')).toBeTrue();
    expect(isFoodbotApiRequest('https://api.foodbot.test/api/v1/Auth/login', 'https://api.foodbot.test/api/v1/')).toBeTrue();
    expect(isFoodbotApiRequest('https://api.foodbot.test.evil.example/api/v1/recipes', 'https://api.foodbot.test/api/v1')).toBeFalse();
    expect(isFoodbotApiRequest('https://api.foodbot.test/api/v1evil', 'https://api.foodbot.test/api/v1')).toBeFalse();
    expect(isFoodbotApiRequest('/assets/data.json', 'https://api.foodbot.test/api/v1')).toBeFalse();
  });
});
