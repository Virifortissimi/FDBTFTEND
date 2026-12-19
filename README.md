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

## Embeds and integrations

- `/integrations` explains both ways to integrate and shows the test and production settings.
- `/embed/calculator` and `/embed/recipe/:slug` are widgets partners place in an iframe. They render without the site's navigation, and `src/embed.js` is the loader script partners add to their page.
- Every other page refuses to render inside another site's frame.
- The calculator's maths lives in `src/app/core/nutrition-targets.ts` and must match the API's `NutritionTargetCalculator`.
- `/api-docs` documents the partner API from `src/app/features/developers/data/api-docs.data.ts`.
