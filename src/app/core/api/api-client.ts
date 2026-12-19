import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiConfiguration } from './generated/api-configuration';
import type { ApiFnOptional, ApiFnRequired } from './generated/foodbot-api';

/**
 * The root the generated functions expect. Their paths already start with `/api/v1`, while
 * `environment.apiUrl` ends with it, so the suffix is removed.
 */
export function apiRootUrl(apiUrl: string = environment.apiUrl): string {
    return String(apiUrl || '').replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
}

/**
 * Calls a generated API function (`src/app/core/api/generated/fn`) with the app's HttpClient, so the
 * auth and timeout interceptors still apply, and returns the response body.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
    private readonly http = inject(HttpClient);
    private readonly config = inject(ApiConfiguration);

    get rootUrl(): string {
        return this.config.rootUrl || apiRootUrl();
    }

    call<P, R>(fn: ApiFnRequired<P, R>, params: P, context?: HttpContext): Observable<R>;
    call<P, R>(fn: ApiFnOptional<P, R>, params?: P, context?: HttpContext): Observable<R>;
    call<P, R>(fn: ApiFnRequired<P, R> | ApiFnOptional<P, R>, params: P, context?: HttpContext): Observable<R> {
        return fn(this.http, this.rootUrl, params, context).pipe(map(response => response.body));
    }
}
