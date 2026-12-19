import { APP_INITIALIZER, ApplicationConfig, isDevMode } from '@angular/core';
import { provideRouter, withInMemoryScrolling, withPreloading } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { serverTimeoutInterceptor } from './core/interceptors/server-timeout.interceptor';
import { provideServiceWorker } from '@angular/service-worker';
import { provideClientHydration } from '@angular/platform-browser';
import { AuthService } from './core/services/auth.service';
import { DeviceModeService } from './core/services/device-mode.service';
import { BrowserDataResetService } from './core/services/browser-data-reset.service';
import { AuthAwarePreloadingStrategy } from './core/services/auth-aware-preloading.strategy';
import { provideErrorReporting } from './core/observability/error-reporting';
import { provideApiConfiguration } from './core/api/generated/api-configuration';
import { apiRootUrl } from './core/api/api-client';

export const appConfig: ApplicationConfig = {
  providers: [
    ...provideErrorReporting(),
    provideApiConfiguration(apiRootUrl()),
    provideRouter(
      routes,
      withPreloading(AuthAwarePreloadingStrategy),
      withInMemoryScrolling({
        anchorScrolling: 'enabled',
        scrollPositionRestoration: 'top'
      })
    ),
    provideHttpClient(withFetch(), withInterceptors([serverTimeoutInterceptor, authInterceptor])),
    {
      provide: APP_INITIALIZER,
      multi: true,
      deps: [BrowserDataResetService],
      useFactory: (browserDataResetService: BrowserDataResetService) => () => browserDataResetService.initialize()
    },
    {
      provide: APP_INITIALIZER,
      multi: true,
      deps: [AuthService],
      useFactory: (authService: AuthService) => () => authService.initialize()
    },
    {
      provide: APP_INITIALIZER,
      multi: true,
      deps: [DeviceModeService],
      useFactory: (deviceModeService: DeviceModeService) => () => deviceModeService.initialize()
    },
    provideServiceWorker('ngsw-worker.js', {
        enabled: !isDevMode(),
        registrationStrategy: 'registerWhenStable:30000'
    }), provideClientHydration()
]
};
