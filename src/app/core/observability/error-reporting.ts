import { ErrorHandler, EnvironmentProviders, Injectable, Injector, PLATFORM_ID, Provider, inject, provideAppInitializer } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { Breadcrumb, Event as SentryEvent } from '@sentry/angular';
import { environment } from '../../../environments/environment';

/**
 * Sentry error reporting for the browser app.
 *
 * Completely inert while `environment.sentry.dsn` is empty (the default): the Sentry SDK is never
 * downloaded or initialised, and errors go to Angular's default handler as before. When a DSN is set,
 * the SDK is loaded lazily in the browser only (never during SSR), so it adds nothing to the initial bundle.
 */
type SentryModule = typeof import('@sentry/angular');

let sentry: SentryModule | null = null;
let loading: Promise<SentryModule | null> | null = null;

export function isErrorReportingEnabled(): boolean {
  return !!environment.sentry?.dsn;
}

/** Call once in main.ts before bootstrapping. Does nothing without a DSN or outside a browser. */
export function initErrorReporting(): Promise<SentryModule | null> {
  if (!isErrorReportingEnabled() || typeof window === 'undefined') {
    return Promise.resolve(null);
  }

  loading ??= import('@sentry/angular')
    .then((module) => {
      const apiOrigin = safeOrigin(environment.apiUrl);
      module.init({
        dsn: environment.sentry.dsn,
        environment: environment.sentry.environment,
        release: environment.sentry.release || undefined,
        integrations: [module.browserTracingIntegration()],
        tracesSampleRate: environment.sentry.tracesSampleRate,
        // Only the FoodBot API receives traceparent/baggage, so browser and API traces link up
        // without sending trace headers to third parties.
        tracePropagationTargets: apiOrigin ? [new RegExp('^' + escapeRegExp(apiOrigin))] : [],
        beforeBreadcrumb: scrubBreadcrumb,
        beforeSend: scrubEvent,
        beforeSendTransaction: scrubEvent
      });
      sentry = module;
      return module;
    })
    .catch((error) => {
      console.warn('Error reporting could not start.', error);
      return null;
    });

  return loading;
}

/**
 * Angular's default handling (console) plus a Sentry report once the SDK has loaded.
 * Errors thrown before it finishes loading are only logged to the console.
 */
@Injectable()
export class ReportingErrorHandler extends ErrorHandler {
  override handleError(error: unknown): void {
    super.handleError(error);
    sentry?.captureException(extractError(error), { mechanism: { type: 'angular', handled: false } });
  }
}

/** Providers for app.config.ts. Without a DSN, Angular keeps its default ErrorHandler. */
export function provideErrorReporting(): (Provider | EnvironmentProviders)[] {
  if (!isErrorReportingEnabled()) {
    return [];
  }

  return [
    { provide: ErrorHandler, useClass: ReportingErrorHandler },
    provideAppInitializer(() => {
      if (!isPlatformBrowser(inject(PLATFORM_ID))) {
        return;
      }

      // Creating Sentry's TraceService starts router navigation spans.
      const injector = inject(Injector);
      void initErrorReporting().then((module) => {
        if (module) {
          injector.get(module.TraceService);
        }
      });
    })
  ];
}

/**
 * Breadcrumbs keep the method, status and path only: query strings can carry tokens (SignalR's
 * access_token), and headers (the auth interceptor's Authorization) are never kept.
 */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (!breadcrumb.data || !['xhr', 'fetch', 'navigation'].includes(breadcrumb.category ?? '')) {
    return breadcrumb;
  }

  const data = { ...breadcrumb.data };
  for (const key of ['url', 'from', 'to']) {
    if (typeof data[key] === 'string') {
      data[key] = stripQuery(data[key] as string);
    }
  }

  delete data['request_headers'];
  delete data['response_headers'];
  return { ...breadcrumb, data };
}

/**
 * Events keep the page path only. The URL's query and fragment can carry tokens (an old email
 * link's #access_token, a reset code), and cookies, headers and the user's email or IP address
 * are never sent.
 */
export function scrubEvent<T extends SentryEvent>(event: T): T {
  if (event.request) {
    const request = { ...event.request };
    if (typeof request.url === 'string') {
      request.url = stripQuery(request.url);
    }
    delete request.query_string;
    delete request.cookies;
    delete request.headers;
    delete request.data;
    event.request = request;
  }

  if (typeof event.transaction === 'string') {
    event.transaction = stripQuery(event.transaction);
  }

  if (event.user) {
    event.user = event.user.id ? { id: event.user.id } : {};
  }

  return event;
}

function extractError(error: unknown): unknown {
  // Angular wraps some errors (for example in zone or HTTP rejections); report the original.
  const candidate = error as { ngOriginalError?: unknown; rejection?: unknown } | null;
  return candidate?.ngOriginalError ?? candidate?.rejection ?? error;
}

function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

function safeOrigin(url: string | undefined): string | null {
  if (!url) {
    return null;
  }

  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
