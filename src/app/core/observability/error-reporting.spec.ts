import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ErrorEvent } from '@sentry/angular';
import { isErrorReportingEnabled, provideErrorReporting, scrubBreadcrumb, scrubEvent } from './error-reporting';

describe('error reporting', () => {
  it('is off when no Sentry DSN is configured', () => {
    expect(isErrorReportingEnabled()).toBeFalse();
    expect(provideErrorReporting()).toEqual([]);
  });

  it('keeps Angular\'s default ErrorHandler when off', () => {
    TestBed.configureTestingModule({ providers: [...provideErrorReporting()] });
    expect(TestBed.inject(ErrorHandler).constructor).toBe(ErrorHandler);
  });

  it('drops query strings and headers from HTTP breadcrumbs', () => {
    const scrubbed = scrubBreadcrumb({
      category: 'fetch',
      data: {
        method: 'GET',
        status_code: 200,
        url: 'https://api.foodbot.test/hubs/recipe-chat?access_token=secret-token',
        request_headers: { Authorization: 'Bearer secret-token' }
      }
    });

    expect(scrubbed?.data?.['url']).toBe('https://api.foodbot.test/hubs/recipe-chat');
    expect(scrubbed?.data?.['request_headers']).toBeUndefined();
    expect(JSON.stringify(scrubbed)).not.toContain('secret-token');
  });

  it('leaves other breadcrumbs alone', () => {
    const breadcrumb = { category: 'console', message: 'hello' };
    expect(scrubBreadcrumb(breadcrumb)).toBe(breadcrumb);
  });

  it('drops tokens, headers and personal data from events', () => {
    const event = {
      type: undefined,
      transaction: '/auth/login?redirect=%2Fdashboard',
      request: {
        url: 'https://foodbot.ng/auth/login#access_token=secret-token',
        query_string: 'access_token=secret-token',
        cookies: { foodbot_refresh: 'secret-cookie' },
        headers: { Authorization: 'Bearer secret-token' }
      },
      user: { id: 'user-1', email: 'person@example.com', ip_address: '10.0.0.1' }
    } as unknown as ErrorEvent;

    const scrubbed = scrubEvent(event);

    expect(scrubbed.request?.url).toBe('https://foodbot.ng/auth/login');
    expect(scrubbed.transaction).toBe('/auth/login');
    expect(scrubbed.user).toEqual({ id: 'user-1' });
    const json = JSON.stringify(scrubbed);
    expect(json).not.toContain('secret');
    expect(json).not.toContain('person@example.com');
  });
});
