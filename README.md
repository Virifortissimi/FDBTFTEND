# FoodBot Website

The FoodBot website and web app: the public marketing pages, recipes, pricing, and the signed-in product (dashboard, meal planner, recipe chat, health tracking, shopping list, courses). Built with Angular and Tailwind, prerendered and deployed to Netlify.

## Run it

```bash
npm install
npm start        # http://localhost:4200, reads settings from .env
```

Copy `.env.example` to `.env` and set `FOODBOT_API_URL` to the API you want to use. `.env` is not committed.

## Build and test

```bash
npm run build                                          # production build into dist/foodbot-ui
npx ng test --watch=false --browsers=ChromeHeadless    # unit tests
```

The build fails if a `localhost` address ends up in the output, so a production build can never point at a development API.

## Things to know

- **Page titles and search settings** for pages that do not set their own live in `src/app/core/services/seo.service.ts`. Add new public pages there and to `src/sitemap.xml`.
- **Signed-in pages** are marked `noindex` and listed in `src/robots.txt`.
- **Styles**: components have a small style budget. Larger page styles go in `src/styles.css`.
- **Home page claims**: user numbers and testimonials must be real. The testimonials list in the home page component is empty on purpose and the section stays hidden until it has entries.
- **API changes**: when a client-facing endpoint changes, update `src/app/features/developers/data/api-docs.data.ts` in the same change.

Conventions for contributors are in `agent.md`.
