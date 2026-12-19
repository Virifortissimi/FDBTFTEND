import { HttpErrorResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';

/** The success envelope every enveloped endpoint returns. */
export interface ApiEnvelope<T> {
    success?: boolean;
    /** Lists and strings are nullable in the contract; `unwrap` passes null through as-is. */
    data: T | null;
    meta?: any;
}

/** Entitlement details the server puts in an error envelope's `meta` when a plan blocks an action. */
export interface EntitlementMeta {
    feature?: string;
    planKey?: string;
    entitlement?: { allowed?: boolean; limit?: number | null; used?: number; remaining?: number | null; message?: string | null };
}

/** A failed call, with the server's first message and any entitlement meta. */
export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly errors: string[] = [],
        readonly meta: EntitlementMeta | null = null
    ) {
        super(message);
        this.name = 'ApiError';
    }

    /** True when the plan does not allow the action (403 with entitlement meta, or 402). */
    get isEntitlementBlock(): boolean {
        return this.status === 402 || (this.status === 403 && !!this.meta?.feature);
    }
}

/** Maps an envelope to its data; a `success: false` body becomes an {@link ApiError}. */
export function unwrap<T>() {
    return (source: Observable<ApiEnvelope<T>>): Observable<T> =>
        source.pipe(map(envelope => {
            if (envelope && envelope.success === false) {
                const errors: string[] = (envelope as any).errors ?? [];
                throw new ApiError(errors[0] || 'The request failed.', 200, errors, envelope.meta ?? null);
            }
            return envelope?.data as T;
        }));
}

/** Turns an HttpErrorResponse (or anything else) into an {@link ApiError} with a readable message. */
export function toApiError(error: unknown, fallback = 'Something went wrong. Try again.'): ApiError {
    if (error instanceof ApiError) {
        return error;
    }
    if (error instanceof HttpErrorResponse) {
        const body = error.error ?? {};
        const errors: string[] = Array.isArray(body.errors) ? body.errors.map(String) : [];
        const message = errors[0] || (typeof body.message === 'string' ? body.message : '') || fallback;
        return new ApiError(message, error.status, errors, body.meta ?? null);
    }
    return new ApiError(fallback, 0);
}
