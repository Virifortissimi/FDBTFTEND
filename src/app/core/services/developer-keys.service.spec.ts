import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { DeveloperKeysService, developerKeysErrorMessage, isVerificationRequired } from './developer-keys.service';

describe('DeveloperKeysService', () => {
  const baseUrl = `${environment.apiUrl}/developer/api-keys`;
  let service: DeveloperKeysService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DeveloperKeysService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the code the user typed to the verify endpoint', () => {
    service.verify('123456').subscribe();

    const request = http.expectOne(`${baseUrl}/verify`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ code: '123456' });
    request.flush({ success: true, data: { verifiedUntil: '2026-11-23T10:00:00Z' } });
  });

  it('creates a key for the chosen environment and returns the full key once', () => {
    let key = '';
    service.create('My app', 'live').subscribe(created => (key = created.key));

    const request = http.expectOne(baseUrl);
    expect(request.request.body).toEqual({ name: 'My app', environment: 'live' });
    request.flush({ success: true, data: { key: 'fb_live_abc', record: { id: '1' } } });

    expect(key).toBe('fb_live_abc');
  });

  it('revokes a key by id', () => {
    service.revoke('key-1').subscribe();

    const request = http.expectOne(`${baseUrl}/key-1`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, data: {} });
  });

  it('shows the message the API sent, and a fallback otherwise', () => {
    const wrongCode = new HttpErrorResponse({ status: 400, error: { success: false, errors: ['That code is not right.'] } });

    expect(developerKeysErrorMessage(wrongCode, 'Fallback')).toBe('That code is not right.');
    expect(developerKeysErrorMessage(new Error('boom'), 'Fallback')).toBe('Fallback');
    expect(developerKeysErrorMessage(new HttpErrorResponse({ status: 0 }), 'Fallback')).toContain('could not reach');
  });

  it('recognises when the emailed code must be confirmed again', () => {
    const lapsed = new HttpErrorResponse({ status: 403, error: { meta: { reason: 'verification_required' } } });
    const limit = new HttpErrorResponse({ status: 403, error: { meta: { reason: 'key_limit' } } });

    expect(isVerificationRequired(lapsed)).toBeTrue();
    expect(isVerificationRequired(limit)).toBeFalse();
  });
});
