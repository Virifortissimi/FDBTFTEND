import { HttpClient } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

interface AuthPublicKeyResponse {
  keyId: string;
  algorithm: string;
  platform: string;
  publicKeySpkiBase64: string;
  issuedAtUtc: string;
  expiresAtUtc: string;
  signatureAlgorithm?: string | null;
  signature?: string | null;
}

/**
 * Encrypts login and registration fields with the API's RSA public key (fetched, verified and cached).
 *
 * `AuthService` loads this file with `import()` the first time someone signs in or registers,
 * so the WebCrypto and key-handling code stays out of the initial bundle.
 */
export class AuthPayloadEncryption {
  private static readonly AUTH_PUBLIC_KEY_PLATFORM = 'web';
  private static readonly AUTH_PUBLIC_KEY_CACHE_KEY = `foodbot.auth.publicKey.v1.${AuthPayloadEncryption.AUTH_PUBLIC_KEY_PLATFORM}`;
  private static readonly AUTH_PUBLIC_KEY_ALGORITHM = 'RSA-OAEP-256';
  private static readonly AUTH_PUBLIC_KEY_SIGNATURE_ALGORITHM = 'RSASSA-PKCS1-v1_5-SHA256';
  private publicKeyPromise: Promise<AuthPublicKeyResponse> | null = null;
  private cachedPublicKey: AuthPublicKeyResponse | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly platformId: object,
    private readonly apiUrl: string
  ) {}

  async buildEncryptedLoginPayload(email: string, password: string) {
    const publicKey = await this.getAuthPublicKey();
    const timestampUnixSeconds = Math.floor(Date.now() / 1000);
    const nonce = this.generateNonce();

    return {
      keyId: publicKey.keyId,
      algorithm: publicKey.algorithm,
      platform: AuthPayloadEncryption.AUTH_PUBLIC_KEY_PLATFORM,
      emailCiphertext: await this.encryptValue(email, publicKey.publicKeySpkiBase64),
      passwordCiphertext: await this.encryptValue(password, publicKey.publicKeySpkiBase64),
      timestampUnixSeconds,
      nonce
    };
  }

  async buildEncryptedRegisterPayload(email: string, firstName: string, lastName: string, password: string) {
    const publicKey = await this.getAuthPublicKey();
    const timestampUnixSeconds = Math.floor(Date.now() / 1000);
    const nonce = this.generateNonce();
    const normalizedFirstName = firstName?.trim() || '';
    const normalizedLastName = lastName?.trim() || '';
    const fullName = `${normalizedFirstName} ${normalizedLastName}`.trim();

    return {
      keyId: publicKey.keyId,
      algorithm: publicKey.algorithm,
      platform: AuthPayloadEncryption.AUTH_PUBLIC_KEY_PLATFORM,
      emailCiphertext: await this.encryptValue(email, publicKey.publicKeySpkiBase64),
      passwordCiphertext: await this.encryptValue(password, publicKey.publicKeySpkiBase64),
      firstNameCiphertext: normalizedFirstName
        ? await this.encryptValue(normalizedFirstName, publicKey.publicKeySpkiBase64)
        : null,
      lastNameCiphertext: normalizedLastName
        ? await this.encryptValue(normalizedLastName, publicKey.publicKeySpkiBase64)
        : null,
      fullNameCiphertext: fullName?.trim()
        ? await this.encryptValue(fullName, publicKey.publicKeySpkiBase64)
        : null,
      timestampUnixSeconds,
      nonce
    };
  }

  async getAuthPublicKey(): Promise<AuthPublicKeyResponse> {
    if (this.cachedPublicKey && !this.isPublicKeyExpired(this.cachedPublicKey)) {
      return this.cachedPublicKey;
    }

    const persistedPublicKey = await this.readPersistedPublicKey();
    if (persistedPublicKey && !this.isPublicKeyExpired(persistedPublicKey)) {
      this.cachedPublicKey = persistedPublicKey;
      return persistedPublicKey;
    }

    if (this.publicKeyPromise) {
      return this.publicKeyPromise;
    }

    this.publicKeyPromise = firstValueFrom(
      this.http.get<{ success: boolean; data: AuthPublicKeyResponse }>(
        `${this.apiUrl}/public-key?platform=${AuthPayloadEncryption.AUTH_PUBLIC_KEY_PLATFORM}`
      )
    ).then(async res => {
      if (!res?.success || !res?.data) {
        throw new Error('Unable to initialize secure authentication.');
      }

      const publicKey = this.normalizePublicKeyResponse(res.data);
      if (!(await this.verifyRuntimePublicKey(publicKey))) {
        throw new Error('Received an unverifiable auth public key.');
      }

      this.cachedPublicKey = publicKey;
      this.persistPublicKey(publicKey);
      return publicKey;
    }).catch(error => {
      const fallbackPublicKey = this.getFallbackPublicKey();
      if (fallbackPublicKey) {
        this.cachedPublicKey = fallbackPublicKey;
        return fallbackPublicKey;
      }

      throw error;
    }).finally(() => {
      this.publicKeyPromise = null;
    });

    return this.publicKeyPromise;
  }

  private isPublicKeyExpired(publicKey: AuthPublicKeyResponse): boolean {
    if (publicKey.algorithm !== AuthPayloadEncryption.AUTH_PUBLIC_KEY_ALGORITHM) {
      return true;
    }

    if (publicKey.platform !== AuthPayloadEncryption.AUTH_PUBLIC_KEY_PLATFORM) {
      return true;
    }

    const expiresAt = Date.parse(publicKey.expiresAtUtc);
    if (Number.isNaN(expiresAt)) {
      return true;
    }

    return expiresAt <= Date.now() + 60_000;
  }

  clearCachedPublicKey() {
    this.cachedPublicKey = null;
    this.publicKeyPromise = null;
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(AuthPayloadEncryption.AUTH_PUBLIC_KEY_CACHE_KEY);
    }
  }

  private async readPersistedPublicKey(): Promise<AuthPublicKeyResponse | null> {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }

    const raw = localStorage.getItem(AuthPayloadEncryption.AUTH_PUBLIC_KEY_CACHE_KEY);
    if (!raw) {
      return null;
    }

    try {
      const publicKey = this.normalizePublicKeyResponse(JSON.parse(raw));
      if (!(await this.verifyRuntimePublicKey(publicKey))) {
        localStorage.removeItem(AuthPayloadEncryption.AUTH_PUBLIC_KEY_CACHE_KEY);
        return null;
      }

      return publicKey;
    } catch {
      localStorage.removeItem(AuthPayloadEncryption.AUTH_PUBLIC_KEY_CACHE_KEY);
      return null;
    }
  }

  private persistPublicKey(publicKey: AuthPublicKeyResponse) {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    localStorage.setItem(AuthPayloadEncryption.AUTH_PUBLIC_KEY_CACHE_KEY, JSON.stringify(publicKey));
  }

  private normalizePublicKeyResponse(value: any): AuthPublicKeyResponse {
    const publicKey: AuthPublicKeyResponse = {
      keyId: String(value?.keyId || '').trim(),
      algorithm: String(value?.algorithm || '').trim(),
      platform: String(value?.platform || AuthPayloadEncryption.AUTH_PUBLIC_KEY_PLATFORM).trim().toLowerCase(),
      publicKeySpkiBase64: String(value?.publicKeySpkiBase64 || '').trim(),
      issuedAtUtc: String(value?.issuedAtUtc || new Date(0).toISOString()).trim(),
      expiresAtUtc: String(value?.expiresAtUtc || '').trim(),
      signatureAlgorithm: value?.signatureAlgorithm == null ? null : String(value.signatureAlgorithm).trim(),
      signature: value?.signature == null ? null : String(value.signature).trim()
    };

    if (!publicKey.keyId
      || publicKey.algorithm !== AuthPayloadEncryption.AUTH_PUBLIC_KEY_ALGORITHM
      || publicKey.platform !== AuthPayloadEncryption.AUTH_PUBLIC_KEY_PLATFORM
      || !publicKey.publicKeySpkiBase64
      || Number.isNaN(Date.parse(publicKey.issuedAtUtc))
      || Number.isNaN(Date.parse(publicKey.expiresAtUtc))) {
      throw new Error('Received an invalid auth public key.');
    }

    return publicKey;
  }

  private getFallbackPublicKey(): AuthPublicKeyResponse | null {
    const configuredFallback = environment.authEncryptionFallback;
    if (!configuredFallback) {
      return null;
    }

    try {
      const publicKey = this.normalizePublicKeyResponse({
        issuedAtUtc: new Date(0).toISOString(),
        ...configuredFallback
      });
      return this.isPublicKeyExpired(publicKey) ? null : publicKey;
    } catch {
      return null;
    }
  }

  private async verifyRuntimePublicKey(publicKey: AuthPublicKeyResponse): Promise<boolean> {
    const signingPublicKey = environment.authSigningPublicKeySpkiBase64?.trim();
    if (!signingPublicKey) {
      return true;
    }

    if (publicKey.signatureAlgorithm !== AuthPayloadEncryption.AUTH_PUBLIC_KEY_SIGNATURE_ALGORITHM
      || !publicKey.signature) {
      return false;
    }

    if (!isPlatformBrowser(this.platformId) || !window.crypto?.subtle) {
      return false;
    }

    try {
      const cryptoKey = await window.crypto.subtle.importKey(
        'spki',
        this.base64ToBytes(signingPublicKey),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      const signatureBytes = this.base64ToBytes(publicKey.signature);
      const payloadBytes = new TextEncoder().encode(this.buildPublicKeySignaturePayload(publicKey));
      return window.crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signatureBytes, payloadBytes);
    } catch {
      return false;
    }
  }

  private buildPublicKeySignaturePayload(publicKey: AuthPublicKeyResponse): string {
    return [
      publicKey.keyId.trim(),
      publicKey.algorithm.trim(),
      publicKey.platform.trim().toLowerCase(),
      publicKey.publicKeySpkiBase64.trim(),
      publicKey.issuedAtUtc.trim(),
      publicKey.expiresAtUtc.trim()
    ].join('\n');
  }

  private async encryptValue(value: string, publicKeySpkiBase64: string): Promise<string> {
    if (!isPlatformBrowser(this.platformId) || !window.crypto?.subtle) {
      throw new Error('Secure authentication is unavailable in this environment.');
    }

    const publicKeyBytes = this.base64ToBytes(publicKeySpkiBase64);
    const cryptoKey = await window.crypto.subtle.importKey(
      'spki',
      publicKeyBytes,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['encrypt']
    );

    const encrypted = await window.crypto.subtle.encrypt(
      { name: 'RSA-OAEP' },
      cryptoKey,
      new TextEncoder().encode(value)
    );

    return this.bytesToBase64(new Uint8Array(encrypted));
  }

  private generateNonce(): string {
    if (isPlatformBrowser(this.platformId) && window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }

  private base64ToBytes(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    return bytes.buffer;
  }

  private bytesToBase64(bytes: Uint8Array): string {
    let binary = '';

    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }

    return btoa(binary);
  }
}
