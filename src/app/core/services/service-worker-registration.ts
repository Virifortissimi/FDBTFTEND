import { ApplicationRef, EnvironmentProviders, NgZone, PLATFORM_ID, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** Same timing as Angular's `registerWhenStable:30000`: once the app is stable, or after 30 s at most. */
const REGISTER_AFTER_MS = 30_000;

/**
 * Registers the Angular service worker (`ngsw-worker.js`) without `@angular/service-worker`.
 *
 * The app never injects `SwUpdate` or `SwPush`, so the client library only did this registration,
 * and it added about 6 kB to the initial bundle. The worker itself (caching, version updates) is
 * unchanged. If update prompts or push are needed later, switch back to `provideServiceWorker`.
 */
export function provideServiceWorkerRegistration(script = 'ngsw-worker.js'): EnvironmentProviders {
  return provideAppInitializer(() => {
    if (isDevMode() || !isPlatformBrowser(inject(PLATFORM_ID)) || !('serviceWorker' in navigator)) {
      return;
    }

    const appRef = inject(ApplicationRef);
    // Outside Angular, or the pending timer itself would keep the app from becoming stable.
    inject(NgZone).runOutsideAngular(() => {
      const timeout = new Promise<void>(resolve => setTimeout(resolve, REGISTER_AFTER_MS));
      void Promise.race([appRef.whenStable(), timeout]).then(() =>
        navigator.serviceWorker.register(script).catch(error =>
          console.error('Service worker registration failed with:', error)
        )
      );
    });
  });
}
