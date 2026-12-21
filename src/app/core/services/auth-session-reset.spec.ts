import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, RouterPreloader } from '@angular/router';

import { AuthService, PAGE_LOCATION } from './auth.service';
import { environment } from '../../../environments/environment';

/** Waits (up to a second) for the asynchronous storage and cache clean-up to finish. */
async function waitFor(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 50 && !condition(); attempt++) {
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}

const SW_DATA_CACHE = 'ngsw:/:test:data:api-freshness:cache';
const SW_ASSET_CACHE = 'ngsw:/:test:assets:app:cache';

describe('AuthService sign-out and session reset', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let assign: jasmine.Spy;

  function signInAs(id: string) {
    (service as any).handleAuth({
      accessToken: 'header.payload.signature',
      accessTokenExpiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
      user: { id, email: `${id}@example.com`, onboardingCompleted: true }
    });
  }

  function create() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: RouterPreloader, useValue: { preload: () => ({ subscribe: () => undefined }) } },
        { provide: PAGE_LOCATION, useValue: { assign } }
      ]
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  }

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    assign = jasmine.createSpy('assign');
    await caches.delete(SW_DATA_CACHE);
    await caches.delete(SW_ASSET_CACHE);
  });

  afterEach(async () => {
    httpMock?.verify();
    localStorage.clear();
    sessionStorage.clear();
    await caches.delete(SW_DATA_CACHE);
    await caches.delete(SW_ASSET_CACHE);
  });

  it('clears user state and storage, keeps device settings, and reloads the sign-in page', async () => {
    create();
    signInAs('user-a');

    localStorage.setItem('foodbot.recipe-chat.messages.v1.user-a', '[{"sender":"user","content":"I am allergic to peanuts"}]');
    localStorage.setItem('foodbot.cache.v1.user-a.profile', '{}');
    localStorage.setItem('foodbot.photo-log.consent.v1', 'yes');
    localStorage.setItem('foodbot.auth.publicKey.v1.web', '{}');
    localStorage.setItem('foodbot_device_mode', 'mobile');
    sessionStorage.setItem('foodbot.recipe-chat.messages.v1.user-a', '[]');
    sessionStorage.setItem('foodbot.recipe-chat.session.v1.user-a', 'session-1');
    sessionStorage.setItem('foodbot.cache.v1.user-a.nutrition', '{}');
    await (await caches.open(SW_DATA_CACHE)).put('/api/v1/recipes/favorites', new Response('[]'));
    await caches.open(SW_ASSET_CACHE);

    const signOut = service.signOut();
    const logout = httpMock.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(logout.request.withCredentials).toBeTrue();
    expect(logout.request.headers.get('X-FoodBot-Client')).toBe('web');
    logout.flush({ success: true });
    await signOut;

    expect(service.user()).toBeNull();
    expect(service.token()).toBeNull();
    expect(localStorage.getItem('foodbot_session_hint')).toBeNull();
    expect(localStorage.getItem('foodbot.recipe-chat.messages.v1.user-a')).toBeNull();
    expect(localStorage.getItem('foodbot.cache.v1.user-a.profile')).toBeNull();
    expect(localStorage.getItem('foodbot.photo-log.consent.v1')).toBeNull();
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.getItem('foodbot.auth.publicKey.v1.web')).toBe('{}');
    expect(localStorage.getItem('foodbot_device_mode')).toBe('mobile');

    const cacheNames = await caches.keys();
    expect(cacheNames).not.toContain(SW_DATA_CACHE);
    expect(cacheNames).toContain(SW_ASSET_CACHE);

    // A full page load is what resets every root service (chat, profile, nutrition, pantry).
    expect(assign).toHaveBeenCalledOnceWith('/auth/login');
  });

  it('still clears local state and reloads when the logout call fails', async () => {
    create();
    signInAs('user-a');
    localStorage.setItem('foodbot.recipe-chat.messages.v1.user-a', '[]');

    const signOut = service.signOut({ returnTo: '/auth/login?accountDeleted=1' });
    httpMock.expectOne(`${environment.apiUrl}/auth/logout`).flush(null, { status: 0, statusText: 'Network error' });
    await signOut;

    expect(service.user()).toBeNull();
    expect(localStorage.getItem('foodbot.recipe-chat.messages.v1.user-a')).toBeNull();
    expect(assign).toHaveBeenCalledOnceWith('/auth/login?accountDeleted=1');
  });

  it('reloads to sign-in, keeping the page to return to, when a signed-in session can no longer refresh', async () => {
    create();
    signInAs('user-a');
    sessionStorage.setItem('foodbot.recipe-chat.messages.v1.user-a', '[]');

    const refresh = service.refreshSession(true);
    httpMock.expectOne(`${environment.apiUrl}/auth/refresh`).flush({ success: false });
    expect(await refresh).toBeNull();
    await waitFor(() => assign.calls.count() > 0);

    expect(service.user()).toBeNull();
    expect(sessionStorage.length).toBe(0);
    const here = `${window.location.pathname}${window.location.search}`;
    expect(assign).toHaveBeenCalledOnceWith(`/auth/login?redirect=${encodeURIComponent(here)}`);
  });

  it('does not reload when nobody was signed in on the page', async () => {
    localStorage.setItem('foodbot_session_hint', '1');
    create();

    const refresh = service.refreshSession(true);
    httpMock.expectOne(`${environment.apiUrl}/auth/refresh`).flush({ success: false });
    await refresh;
    await waitFor(() => assign.calls.count() > 0);

    expect(assign).not.toHaveBeenCalled();
  });

  it('does not call refresh in front of anonymous requests', async () => {
    create();
    expect(await service.ensureValidToken()).toBeNull();
    httpMock.expectNone(`${environment.apiUrl}/auth/refresh`);
  });

  it('removes chat history and cache entries older versions left in localStorage', () => {
    localStorage.setItem('foodbot.recipe-chat.messages.v1', '[]');
    localStorage.setItem('foodbot.recipe-chat.messages.v1.user-a', '[]');
    localStorage.setItem('foodbot.cache.v1.user-a.profile', '{}');
    create();

    expect(localStorage.getItem('foodbot.recipe-chat.messages.v1')).toBeNull();
    expect(localStorage.getItem('foodbot.recipe-chat.messages.v1.user-a')).toBeNull();
    expect(localStorage.getItem('foodbot.cache.v1.user-a.profile')).toBeNull();
  });

  it('no longer turns an access token from a link into a session', () => {
    create();
    expect((service as any).completeSessionFromAccessToken).toBeUndefined();
  });
});
