import { isPlatformServer } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { timeout } from 'rxjs';

/** How long a page being rendered on the server (or at build time) waits for the API. */
const SERVER_REQUEST_TIMEOUT_MS = 10_000;

/**
 * While prerendering, a slow or sleeping API must not hang the build. Requests made on the
 * server give up after ten seconds; the page then renders without that data and loads it
 * in the browser as usual. Requests made in the browser are not affected.
 */
export const serverTimeoutInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isPlatformServer(inject(PLATFORM_ID))) {
    return next(req);
  }

  return next(req).pipe(timeout(SERVER_REQUEST_TIMEOUT_MS));
};
