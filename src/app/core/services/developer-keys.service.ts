import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export type ApiKeyEnvironment = 'test' | 'live';

export interface DeveloperApiKey {
  id: string;
  name: string;
  environment: ApiKeyEnvironment;
  /** The first characters of the key, enough to recognise it. The full key is never stored. */
  keyPrefix: string;
  requestsPerMinute: number;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface DeveloperKeysStatus {
  /** True while the emailed code is confirmed and keys can be created or revoked. */
  verified: boolean;
  verifiedUntil: string | null;
  /** The account email with the middle hidden. */
  email: string;
  maxKeysPerEnvironment: number;
  keys: DeveloperApiKey[];
}

export interface CreatedDeveloperKey {
  /** The full key. Returned once, at creation. */
  key: string;
  record: DeveloperApiKey;
}

interface Envelope<T> {
  success: boolean;
  data: T;
  errors?: string[] | null;
}

/** Self-service API keys for the signed-in user. */
@Injectable({ providedIn: 'root' })
export class DeveloperKeysService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/developer/api-keys`;

  getStatus(): Observable<DeveloperKeysStatus> {
    return this.http.get<Envelope<DeveloperKeysStatus>>(this.baseUrl).pipe(map(response => response.data));
  }

  /** Emails a six-digit code to the account address. */
  sendCode(): Observable<{ message: string }> {
    return this.http.post<Envelope<{ message: string }>>(`${this.baseUrl}/verification-code`, {}).pipe(map(response => response.data));
  }

  verify(code: string): Observable<{ verifiedUntil: string }> {
    return this.http.post<Envelope<{ verifiedUntil: string }>>(`${this.baseUrl}/verify`, { code }).pipe(map(response => response.data));
  }

  create(name: string, keyEnvironment: ApiKeyEnvironment): Observable<CreatedDeveloperKey> {
    return this.http
      .post<Envelope<CreatedDeveloperKey>>(this.baseUrl, { name, environment: keyEnvironment })
      .pipe(map(response => response.data));
  }

  revoke(id: string): Observable<void> {
    return this.http.delete<Envelope<unknown>>(`${this.baseUrl}/${id}`).pipe(map(() => undefined));
  }
}

/** The message the API sent with a failed request, or a fallback. */
export function developerKeysErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'We could not reach FoodBot. Check your connection and try again.';
    }

    const first = (error.error as Envelope<unknown> | null)?.errors?.[0];
    if (typeof first === 'string' && first.trim()) {
      return first;
    }
  }

  return fallback;
}

/** True when the API says the emailed code must be confirmed (again). */
export function isVerificationRequired(error: unknown): boolean {
  return error instanceof HttpErrorResponse
    && error.status === 403
    && (error.error as { meta?: { reason?: string } } | null)?.meta?.reason === 'verification_required';
}
