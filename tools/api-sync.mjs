// Copies the backend contract into api/foodbot.v1.json (the pinned copy this repo generates from).
// Usage: npm run api:sync [-- <path to foodbot.v1.json>]
// Default source: ../FoodbotBackend/openapi/foodbot.v1.json. Then run `npm run api:generate`.
import { copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(process.argv[2] ?? resolve(root, '../FoodbotBackend/openapi/foodbot.v1.json'));
if (!existsSync(source)) {
    console.error(`Contract not found: ${source}`);
    process.exit(1);
}
copyFileSync(source, resolve(root, 'api/foodbot.v1.json'));
console.log(`Copied ${source} to api/foodbot.v1.json`);
