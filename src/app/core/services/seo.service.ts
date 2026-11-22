import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Recipe } from '../services/recipe.service';

/** Image used when a page is shared and has no image of its own. */
const DEFAULT_SHARE_IMAGE = 'https://foodbot.ng/assets/images/optimized/hero-bowl.jpg';

/** Public pages that do not set their own meta tags. */
const PUBLIC_PAGE_META: Record<string, { title: string; description: string; noindex?: boolean }> = {
    '/pricing': {
        title: 'Pricing: Free, Pro and Nutrition Coach Plans',
        description: 'Start free with an AI meal plan, recipe chat and nutrition tracking. Upgrade to Pro or Nutrition Coach for more plans, unlimited chat and the AI Coach.'
    },
    '/about': {
        title: 'About FoodBot',
        description: 'FoodBot is an AI meal-planning and nutrition app built around Nigerian and African food, made by Scalefort.'
    },
    '/contact': {
        title: 'Contact Us',
        description: 'Get help with your FoodBot account, send feedback, or talk to us about partnerships and API access.'
    },
    '/careers': {
        title: 'Careers',
        description: 'Work with the team building practical nutrition tools for African food.'
    },
    '/privacy-policy': {
        title: 'Privacy Policy',
        description: 'How FoodBot collects, uses and protects your personal information.'
    },
    '/terms-of-service': {
        title: 'Terms of Service',
        description: 'The terms that apply when you use FoodBot websites, apps and subscriptions.'
    },
    '/legal': {
        title: 'Privacy Policy and Terms of Service',
        description: 'FoodBot privacy policy and terms of service.'
    },
    '/auth/login': {
        title: 'Sign In',
        description: 'Sign in to your FoodBot account.',
        noindex: true
    },
    '/auth/register': {
        title: 'Create Your Free Account',
        description: 'Create a free FoodBot account to get an AI meal plan, recipe chat and nutrition tracking.'
    }
};

/** Signed-in pages: given a sensible title and kept out of search results. */
const PRIVATE_PAGE_TITLES: { prefix: string; title: string }[] = [
    { prefix: '/dashboard', title: 'Dashboard' },
    { prefix: '/meal-planner', title: 'Meal Planner' },
    { prefix: '/recipe-chat', title: 'Recipe Chat' },
    { prefix: '/nutrition', title: 'Health Tracking' },
    { prefix: '/shopping-list', title: 'Shopping List' },
    { prefix: '/profile', title: 'Profile' },
    { prefix: '/onboarding', title: 'Set Up Your Profile' },
    { prefix: '/learn/courses', title: 'Courses' },
    { prefix: '/learn/lessons', title: 'Lesson' }
];

@Injectable({ providedIn: 'root' })
export class SeoService {
    private isBrowser: boolean;

    constructor(
        private meta: Meta,
        private titleService: Title,
        @Inject(DOCUMENT) private doc: Document,
        @Inject(PLATFORM_ID) platformId: object
    ) {
        this.isBrowser = isPlatformBrowser(platformId);
    }

    /**
     * Dedicated method for Recipe pages as per SEO Guide Section 5.7
     */
    setRecipeMeta(recipe: Recipe): void {
        const title = `${recipe.name} Recipe | FoodBot`;
        this.titleService.setTitle(title);

        const description = this.buildRecipeDescription(recipe);
        this.meta.updateTag({ name: 'description', content: description });

        // Open Graph
        this.meta.updateTag({ property: 'og:title', content: title });
        this.meta.updateTag({ property: 'og:description', content: description });
        this.meta.updateTag({ property: 'og:image', content: recipe.imageUrl || DEFAULT_SHARE_IMAGE });
        this.meta.updateTag({ name: 'robots', content: 'index, follow' });
        this.meta.updateTag({ property: 'og:url', content: `https://foodbot.ng/recipes/${recipe.slug}` });
        this.meta.updateTag({ property: 'og:type', content: 'article' });

        // Twitter
        this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
        this.meta.updateTag({ name: 'twitter:title', content: title });
        this.meta.updateTag({ name: 'twitter:description', content: description });
        this.meta.updateTag({ name: 'twitter:image', content: recipe.imageUrl || DEFAULT_SHARE_IMAGE });

        // Canonical
        this.setCanonical(`/recipes/${recipe.slug}`);

        // JSON-LD (Section 5.1 & 5.4)
        this.injectJsonLd(this.buildRecipeSchema(recipe), 'recipe-jsonld');
        this.injectJsonLd(this.buildBreadcrumbSchema([
            { name: 'Home', url: 'https://foodbot.ng' },
            { name: 'Recipes', url: 'https://foodbot.ng/recipes' },
            { name: recipe.name },
        ]), 'breadcrumb-jsonld');
    }

    setPageMeta(data: { title: string; description: string; url: string; image?: string; noindex?: boolean }): void {
        const fullTitle = /foodbot/i.test(data.title) ? data.title : `${data.title} | FoodBot`;
        const image = data.image || DEFAULT_SHARE_IMAGE;
        this.titleService.setTitle(fullTitle);
        this.meta.updateTag({ name: 'description', content: data.description });

        if (data.noindex) {
            this.setNoIndex();
        } else {
            this.meta.updateTag({ name: 'robots', content: 'index, follow' });
        }

        this.meta.updateTag({ property: 'og:title', content: fullTitle });
        this.meta.updateTag({ property: 'og:description', content: data.description });
        this.meta.updateTag({ property: 'og:image', content: image });
        this.meta.updateTag({ property: 'og:type', content: 'website' });
        this.meta.updateTag({ property: 'og:site_name', content: 'FoodBot' });
        this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
        this.meta.updateTag({ name: 'twitter:title', content: fullTitle });
        this.meta.updateTag({ name: 'twitter:description', content: data.description });
        this.meta.updateTag({ name: 'twitter:image', content: image });
        this.meta.updateTag({ property: 'og:url', content: `https://foodbot.ng${data.url}` });

        this.setCanonical(data.url);
    }

    /**
     * Sets the title and description for pages that do not set their own, and marks
     * signed-in pages as not indexable. Call on every completed navigation so a page
     * never keeps the previous page's title or canonical link.
     *
     * Pages that call setPageMeta or setRecipeMeta themselves (home, recipes, glossary,
     * help, API docs) are deliberately absent from the tables below.
     */
    applyRouteDefaults(url: string): void {
        const path = (url.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';

        if (!path.startsWith('/recipes/')) {
            this.doc.getElementById('recipe-jsonld')?.remove();
            this.doc.getElementById('breadcrumb-jsonld')?.remove();
        }

        const publicPage = PUBLIC_PAGE_META[path];
        if (publicPage) {
            this.setPageMeta({ ...publicPage, url: path });
            return;
        }

        const privatePage = PRIVATE_PAGE_TITLES.find(entry => path === entry.prefix || path.startsWith(`${entry.prefix}/`));
        if (privatePage) {
            this.setPageMeta({
                title: privatePage.title,
                description: 'Sign in to FoodBot to plan meals, track nutrition and manage your account.',
                url: path,
                noindex: true
            });
        }
    }

    setCanonical(path: string): void {
        const url = `https://foodbot.ng${path}`;
        let link = this.doc.querySelector('link[rel="canonical"]') as HTMLLinkElement
            ?? this.doc.createElement('link');
        link.setAttribute('rel', 'canonical');
        link.setAttribute('href', url);
        if (!link.parentNode) this.doc.head.appendChild(link);
    }

    setNoIndex(): void {
        this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    }

    private injectJsonLd(schema: object, id: string): void {
        // Remove existing if any
        const existing = this.doc.getElementById(id);
        if (existing) existing.remove();

        const script = this.doc.createElement('script');
        script.type = 'application/ld+json';
        script.id = id;
        script.text = JSON.stringify(schema);
        this.doc.head.appendChild(script);
    }

    private buildRecipeDescription(recipe: Recipe): string {
        const nutrition = recipe.hasNutrition
            ? ` ${recipe.calories} calories and ${recipe.proteinG}g protein per serving.`
            : '';
        return `Make ${recipe.name} at home with ${recipe.ingredients.length} ingredients and `
            + `step-by-step instructions.${nutrition} Save it and plan your week on FoodBot.`;
    }

    private buildRecipeSchema(recipe: Recipe): object {
        // Only describe what the recipe really has: search engines penalise structured data
        // that does not match the page (for example zero-calorie nutrition or a missing image).
        const schema: Record<string, unknown> = {
            "@context": "https://schema.org",
            "@type": "Recipe",
            "name": recipe.name,
            "description": recipe.description,
            "author": { "@type": "Organization", "name": "FoodBot" },
            "recipeCuisine": recipe.cuisine || "Nigerian",
            "recipeIngredient": recipe.ingredients.map(ingredient =>
                `${ingredient.quantity > 0 ? `${ingredient.quantity} ${ingredient.unit} ` : ''}${ingredient.name}`.trim()),
            "recipeInstructions": recipe.steps.map(step => ({ "@type": "HowToStep", "text": step.instruction }))
        };

        if (recipe.imageUrl) schema["image"] = [recipe.imageUrl];
        if (recipe.dietaryTags.length > 0) schema["keywords"] = recipe.dietaryTags.join(', ');
        if (recipe.prepTimeMinutes > 0) schema["prepTime"] = `PT${recipe.prepTimeMinutes}M`;
        if (recipe.cookTimeMinutes > 0) schema["cookTime"] = `PT${recipe.cookTimeMinutes}M`;
        if (recipe.servings > 0) schema["recipeYield"] = `${recipe.servings} servings`;
        if (recipe.hasNutrition) {
            schema["nutrition"] = {
                "@type": "NutritionInformation",
                "calories": `${recipe.calories} calories`,
                "proteinContent": `${recipe.proteinG} g`,
                "carbohydrateContent": `${recipe.carbsG} g`,
                "fatContent": `${recipe.fatG} g`
            };
        }

        return schema;
    }

    private buildBreadcrumbSchema(items: { name: string; url?: string }[]): object {
        return {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": items.map((item, i) => ({
                "@type": "ListItem",
                "position": i + 1,
                "name": item.name,
                "item": item.url
            }))
        };
    }
}
