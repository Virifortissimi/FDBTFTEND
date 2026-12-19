type RuntimeConfig = {
    apiUrl?: string;
    aiCoach?: {
        enabled?: boolean;
        whatsappUrl?: string;
    };
    authEncryptionFallback?: {
        keyId?: string;
        algorithm?: string;
        publicKeySpkiBase64?: string;
        expiresAtUtc?: string;
    };
    authSigningPublicKeySpkiBase64?: string;
    sentry?: {
        dsn?: string;
        environment?: string;
        release?: string;
        tracesSampleRate?: number;
    };
};

const runtimeConfig = (globalThis as typeof globalThis & { __FOODBOT_CONFIG__?: RuntimeConfig }).__FOODBOT_CONFIG__ || {};

export const environment = {
    production: false,
    apiUrl: runtimeConfig.apiUrl || 'http://localhost:8092/api/v1',
    aiCoach: {
        enabled: runtimeConfig.aiCoach?.enabled ?? true,
        whatsappUrl: runtimeConfig.aiCoach?.whatsappUrl || ''
    },
    authEncryptionFallback: runtimeConfig.authEncryptionFallback,
    authSigningPublicKeySpkiBase64: runtimeConfig.authSigningPublicKeySpkiBase64,
    // Error reporting stays off while dsn is empty (the default). Set it per environment through runtime config.
    sentry: {
        dsn: runtimeConfig.sentry?.dsn || '',
        environment: runtimeConfig.sentry?.environment || 'development',
        release: runtimeConfig.sentry?.release || '',
        tracesSampleRate: runtimeConfig.sentry?.tracesSampleRate ?? 0
    }
};
