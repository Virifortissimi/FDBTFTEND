import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { isErrorReportingEnabled, provideErrorReporting, scrubBreadcrumb } from './error-reporting';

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
});
