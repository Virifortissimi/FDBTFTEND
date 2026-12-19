// Turns the pinned backend contract (api/foodbot.v1.json) into the client contract that
// ng-openapi-gen reads (api/foodbot.v1.client.json). Run through `npm run api:generate`.
//
// What it does, and why:
// - Keeps only operations whose x-foodbot-audience is public, app or partner (no admin), and skips
//   x-foodbot-codegen: skip.
// - Keeps one JSON media type per body (plus multipart), so each operation gets one function.
// - Turns the .NET "number or numeric string" schemas (anyOf [number, string]) into plain numbers:
//   the server always writes numbers; strings are only accepted on input.
// - Turns oneOf [null, $ref] into a nullable $ref.
// - Gives 2xx responses with no declared body an untyped JSON body. Those actions have not moved to
//   typed results yet; their facades keep their own interfaces until they do.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const input = resolve(root, 'api/foodbot.v1.json');
const output = resolve(root, 'api/foodbot.v1.client.json');

const AUDIENCES = new Set(['public', 'app', 'partner']);
const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'];
const KEEP_MEDIA = ['application/json', 'multipart/form-data'];

const spec = JSON.parse(readFileSync(input, 'utf8'));

const isNull = s => s && Array.isArray(s.enum) && s.enum.length === 1 && s.enum[0] === null;

function simplify(node) {
    if (Array.isArray(node)) return node.map(simplify);
    if (!node || typeof node !== 'object') return node;

    let out = {};
    for (const [key, value] of Object.entries(node)) out[key] = simplify(value);

    if (Array.isArray(out.anyOf)) {
        const numeric = out.anyOf.find(s => s.type === 'number' || s.type === 'integer');
        const rest = out.anyOf.filter(s => s !== numeric);
        if (numeric && rest.every(s => s.type === 'string' || isNull(s))) {
            const nullable = out.nullable || rest.some(isNull);
            const { anyOf, pattern, ...others } = out;
            out = { ...others, type: numeric.type };
            if (nullable) out.nullable = true;
        }
    }

    for (const key of ['oneOf', 'anyOf']) {
        if (Array.isArray(out[key]) && out[key].length === 2 && out[key].some(isNull)) {
            const other = out[key].find(s => !isNull(s));
            const { [key]: _, ...others } = out;
            out = other.$ref ? { ...others, allOf: [other], nullable: true } : { ...others, ...other, nullable: true };
        }
    }

    return out;
}

function pickMedia(content) {
    if (!content) return content;
    const picked = {};
    for (const media of KEEP_MEDIA) if (content[media]) picked[media] = content[media];
    return Object.keys(picked).length ? picked : content;
}

const paths = {};
for (const [path, item] of Object.entries(spec.paths)) {
    const kept = {};
    for (const method of METHODS) {
        const op = item[method];
        if (!op || !AUDIENCES.has(op['x-foodbot-audience']) || op['x-foodbot-codegen'] === 'skip') continue;
        if (op.requestBody?.content) op.requestBody.content = pickMedia(op.requestBody.content);
        for (const [status, response] of Object.entries(op.responses ?? {})) {
            if (response.content) {
                response.content = pickMedia(response.content);
            } else if (/^2\d\d$/.test(status) && status !== '204') {
                response.content = { 'application/json': { schema: {} } };
            }
        }
        kept[method] = op;
    }
    if (Object.keys(kept).length) {
        const shared = Object.fromEntries(Object.entries(item).filter(([k]) => !METHODS.includes(k)));
        paths[path] = { ...shared, ...kept };
    }
}

const client = simplify({ ...spec, paths });
writeFileSync(output, JSON.stringify(client, null, 2) + '\n');
console.log(`api/foodbot.v1.client.json: ${Object.keys(paths).length} paths`);
