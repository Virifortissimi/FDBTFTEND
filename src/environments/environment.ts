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
    authSigningPublicKeySpkiBase64: runtimeConfig.authSigningPublicKeySpkiBase64
};
