import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { environment } from '../../../environments/environment';

const AUTH_ENDPOINT_PATTERN = /\/api\/v1\/auth\/(public-key|login|register|exchange|refresh|logout)(?=[/?]|$)/i;
const RETRY_HEADER = 'X-FoodBot-Auth-Retry';
/** Angular's service worker sends requests with this header straight to the network. */
export const SW_BYPASS_HEADER = 'ngsw-bypass';

/**
 * True when the request goes to the FoodBot API. Only those requests get the access token (and
 * only they may trigger a session refresh), so a call to any other host never carries it.
 */
export function isFoodbotApiRequest(url: string, apiUrl: string = environment.apiUrl): boolean {
    const base = String(apiUrl || '').replace(/\/+$/, '').toLowerCase();
    return !!base && url.toLowerCase().startsWith(`${base}/`);
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
    if (!isFoodbotApiRequest(req.url)) {
        return next(req);
    }

    const authService = inject(AuthService);
    const isAuthRequest = AUTH_ENDPOINT_PATTERN.test(req.url);

    if (isAuthRequest) {
        return next(req.clone({ withCredentials: true })).pipe(
            catchError((error: HttpErrorResponse) => throwError(() => error))
        );
    }

    return from(authService.ensureValidToken()).pipe(
        switchMap(token => {
            const hasAuthorizationHeader = req.headers.has('Authorization');
            let authReq = req;

            if (token && !hasAuthorizationHeader && !isAuthRequest) {
                authReq = authReq.clone({
                    setHeaders: {
                        Authorization: `Bearer ${token}`,
                        // Signed-in responses are per user (favourites, plan limits). The service
                        // worker caches by URL only, so it must not keep them for the next user.
                        [SW_BYPASS_HEADER]: 'true'
                    }
                });
            }

            return next(authReq).pipe(
                catchError((error: HttpErrorResponse) => {
                    const alreadyRetried = authReq.headers.has(RETRY_HEADER);
                    if (error.status !== 401 || isAuthRequest || alreadyRetried || isExternalServiceAuthFailure(error)) {
                        return throwError(() => error);
                    }

                    return from(authService.refreshSession()).pipe(
                        switchMap(refreshedToken => {
                            if (!refreshedToken) {
                                void authService.signOut();
                                return throwError(() => error);
                            }

                            const retryReq = authReq.clone({
                                setHeaders: {
                                    Authorization: `Bearer ${refreshedToken}`,
                                    [SW_BYPASS_HEADER]: 'true',
                                    [RETRY_HEADER]: '1'
                                }
                            });

                            return next(retryReq);
                        }),
                        catchError(refreshError => {
                            void authService.signOut();
                            return throwError(() => refreshError);
                        })
                    );
                })
            );
        })
    );
};

function isExternalServiceAuthFailure(error: HttpErrorResponse): boolean {
    const message = [
        error.error?.errors?.[0],
        error.error?.message,
        error.message
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    return message.includes('github models')
        || message.includes('configured github models pat')
        || message.includes('external service');
}
