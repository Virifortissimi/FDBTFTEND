# API client

`generated/` is written by ng-openapi-gen from `api/foodbot.v1.client.json`. Never edit it by hand.

- `api/foodbot.v1.json` is the pinned copy of the backend contract (`FoodbotBackend/openapi/foodbot.v1.json`).
- `npm run api:sync [-- <path>]` copies the contract in and regenerates; `npm run api:generate` regenerates from the pinned copy.
- `tools/filter-contract.mjs` keeps public, app and partner operations, and gives actions without a typed
  response an untyped JSON body. Their facades keep their own interfaces until the backend types them.
- CI fails if `generated/` is stale.

Call generated functions through `ApiClient.call(fn, params)` so the interceptors apply. Import each function
from its own file under `generated/fn/`, not from `generated/functions.ts`: every function file assigns
`fn.PATH` at the top level, so the barrel defeats tree-shaking.
Use `unwrap()` for typed envelopes and `toApiError()` for readable errors and entitlement meta.
