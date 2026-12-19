# App link verification files

Copied to `/.well-known/` in the build (this README is not). Netlify serves them as JSON
(`netlify.toml`); the SPA fallback and the service worker leave `/.well-known/*` alone.

Replace the placeholders before a mobile release:

- `assetlinks.json` (Android App Links, package `com.foodbot.app`):
  `REPLACE_WITH_PLAY_APP_SIGNING_SHA256` is the SHA-256 of the Play App Signing key
  (Play Console > Test and release > App integrity), and `REPLACE_WITH_UPLOAD_KEY_SHA256`
  is the SHA-256 of your upload key (`keytool -list -v -keystore upload-keystore.jks`).
- `apple-app-site-association` (iOS Universal Links, bundle id `com.foodbot.app`):
  `REPLACE_WITH_APPLE_TEAM_ID` is the Team ID from the Apple Developer account (Membership details).

The paths are the app's links, `https://foodbot.ng/app/<path>`, limited to the routes the
mobile deep-link allowlist accepts (`foodbot_mobile/lib/app/router/deep_links.dart`).
Keep the two lists in step when that allowlist changes.
