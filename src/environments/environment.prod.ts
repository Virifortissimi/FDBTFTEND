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
const processEnv = (globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } }).process?.env || {};

export const environment = {
    production: true,
    apiUrl: runtimeConfig.apiUrl || processEnv['FOODBOT_API_URL'] || processEnv['API_URL'] || 'https://foodbot-api-latest.onrender.com/api/v1',
    aiCoach: {
        enabled: runtimeConfig.aiCoach?.enabled ?? parseRuntimeBoolean(processEnv['FOODBOT_AI_COACH_ENABLED']) ?? true,
        whatsappUrl: runtimeConfig.aiCoach?.whatsappUrl || processEnv['FOODBOT_AI_COACH_WHATSAPP_URL'] || ''
    },
    authEncryptionFallback: runtimeConfig.authEncryptionFallback,
    authSigningPublicKeySpkiBase64: runtimeConfig.authSigningPublicKeySpkiBase64,
    // Error reporting stays off while dsn is empty (the default). Set it per environment through runtime config.
    sentry: {
        dsn: runtimeConfig.sentry?.dsn || processEnv['FOODBOT_SENTRY_DSN'] || '',
        environment: runtimeConfig.sentry?.environment || processEnv['FOODBOT_SENTRY_ENVIRONMENT'] || 'production',
        release: runtimeConfig.sentry?.release || processEnv['FOODBOT_SENTRY_RELEASE'] || '',
        tracesSampleRate: runtimeConfig.sentry?.tracesSampleRate ?? parseRuntimeNumber(processEnv['FOODBOT_SENTRY_TRACES_SAMPLE_RATE']) ?? 0
    }
};

function parseRuntimeNumber(value: string | undefined): number | undefined {
    if (value == null || value === '') {
        return undefined;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function parseRuntimeBoolean(value: string | undefined): boolean | undefined {
    if (value == null || value === '') {
        return undefined;
    }

    return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}
