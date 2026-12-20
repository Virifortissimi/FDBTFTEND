import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, RouterPreloader } from '@angular/router';

import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

/** Lets pending promise callbacks run, so a request made after an await has been issued. */
const settle = () => new Promise<void>(resolve => setTimeout(resolve));

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  const publicKeyCacheKey = 'foodbot.auth.publicKey.v1.web';

  const validPublicKey = {
    keyId: 'auth-test-key',
    algorithm: 'RSA-OAEP-256',
    platform: 'web',
    publicKeySpkiBase64: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A',
    expiresAtUtc: new Date(Date.now() + 10 * 60 * 1000).toISOString()
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: RouterPreloader, useValue: { preload: () => ({ subscribe: () => undefined }) } }
      ]
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should fetch and persist auth public key metadata', async () => {
    const promise = (await (service as any).payloadEncryption()).getAuthPublicKey();
    await settle(); // the service checks its cache asynchronously before it calls the API

    const request = httpMock.expectOne(`${environment.apiUrl}/auth/public-key?platform=web`);
    request.flush({ success: true, data: validPublicKey });

    const publicKey = await promise;

    expect(publicKey).toEqual({
      ...validPublicKey,
      issuedAtUtc: new Date(0).toISOString(),
      signatureAlgorithm: null,
      signature: null
    });
    expect(JSON.parse(localStorage.getItem(publicKeyCacheKey) || '{}')).toEqual(publicKey);
  });

  it('should reuse persisted auth public key while it is valid', async () => {
    localStorage.setItem(publicKeyCacheKey, JSON.stringify(validPublicKey));

    const publicKey = await (await (service as any).payloadEncryption()).getAuthPublicKey();

    expect(publicKey).toEqual({
      ...validPublicKey,
      issuedAtUtc: new Date(0).toISOString(),
      signatureAlgorithm: null,
      signature: null
    });
    httpMock.expectNone(`${environment.apiUrl}/auth/public-key?platform=web`);
  });

  it('should clear malformed persisted auth public key and refetch', async () => {
    localStorage.setItem(publicKeyCacheKey, '{not-json');

    const promise = (await (service as any).payloadEncryption()).getAuthPublicKey();
    await settle(); // the service checks its cache asynchronously before it calls the API

    const request = httpMock.expectOne(`${environment.apiUrl}/auth/public-key?platform=web`);
    request.flush({ success: true, data: validPublicKey });

    await promise;

    const publicKey = JSON.parse(localStorage.getItem(publicKeyCacheKey) || '{}');
    expect(publicKey).toEqual({
      ...validPublicKey,
      issuedAtUtc: new Date(0).toISOString(),
      signatureAlgorithm: null,
      signature: null
    });
  });
});
