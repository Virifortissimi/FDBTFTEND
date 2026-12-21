const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outputPath = path.join(root, 'src', 'runtime-config.js');
const mode = process.argv.includes('--empty') ? 'empty' : 'local';

// The production build (--empty) takes nothing from .env files. It only reads the auth signing
// public key from the build environment (a Netlify environment variable): it is public, and with it
// the app refuses an auth encryption key the API did not sign.
const env = mode === 'empty'
  ? pick(process.env, ['FOODBOT_AUTH_SIGNING_PUBLIC_KEY_SPKI_BASE64'])
  : {
      ...readEnvFile(path.join(root, '.env')),
      ...readEnvFile(path.join(root, '.env.local')),
      ...process.env,
    };

const runtimeConfig = compact({
  apiUrl: env.FOODBOT_API_URL || env.API_URL,
  aiCoach: compact({
    enabled: parseBoolean(env.FOODBOT_AI_COACH_ENABLED),
    whatsappUrl: env.FOODBOT_AI_COACH_WHATSAPP_URL,
  }),
  authEncryptionFallback: compact({
    keyId: env.FOODBOT_AUTH_FALLBACK_KEY_ID,
    algorithm: env.FOODBOT_AUTH_FALLBACK_ALGORITHM,
    publicKeySpkiBase64: env.FOODBOT_AUTH_FALLBACK_PUBLIC_KEY_SPKI_BASE64,
    expiresAtUtc: env.FOODBOT_AUTH_FALLBACK_EXPIRES_AT_UTC,
  }),
  authSigningPublicKeySpkiBase64: env.FOODBOT_AUTH_SIGNING_PUBLIC_KEY_SPKI_BASE64,
  sentry: compact({
    dsn: env.FOODBOT_SENTRY_DSN,
    environment: env.FOODBOT_SENTRY_ENVIRONMENT,
    release: env.FOODBOT_SENTRY_RELEASE,
    tracesSampleRate: parseNumber(env.FOODBOT_SENTRY_TRACES_SAMPLE_RATE),
  }),
});

fs.writeFileSync(
  outputPath,
  `globalThis.__FOODBOT_CONFIG__ = ${JSON.stringify(runtimeConfig, null, 2)};\n`
);

console.log(`Wrote ${path.relative(root, outputPath)} for ${mode} runtime config.`);

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  const result = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const equalsIndex = trimmed.indexOf('=');
    if (equalsIndex < 1) {
      continue;
    }

    const key = trimmed.slice(0, equalsIndex).trim();
    const rawValue = trimmed.slice(equalsIndex + 1).trim();
    result[key] = unquote(rawValue);
  }

  return result;
}

function pick(source, keys) {
  return Object.fromEntries(keys.filter(key => source[key]).map(key => [key, source[key]]));
}

function unquote(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

function compact(value) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => {
      if (entry == null || entry === '') {
        return false;
      }

      if (typeof entry === 'object' && !Array.isArray(entry)) {
        return Object.keys(entry).length > 0;
      }

      return true;
    })
  );
}

function parseNumber(value) {
  if (value == null || value === '') {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseBoolean(value) {
  if (value == null || value === '') {
    return undefined;
  }

  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}
