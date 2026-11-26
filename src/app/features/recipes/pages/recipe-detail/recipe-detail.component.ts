import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { RecipeService, Recipe, RecipeIngredient, formatIngredientAmount } from '../../../../core/services/recipe.service';
import { SeoService } from '../../../../core/services/seo.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { RevealDirective } from '../../../../shared/directives/reveal.directive';
import { ParticleFieldComponent } from '../../../../shared/components/particle-field/particle-field.component';

@Component({
    selector: 'app-recipe-detail',
    imports: [CommonModule, RouterModule, RevealDirective, ParticleFieldComponent],
    styles: [`
      .recipe-fact { padding: 1rem 1.25rem; }
      .recipe-fact__label { display: block; font-size: 0.75rem; font-weight: 700; color: var(--ink-tertiary); text-transform: uppercase; margin-bottom: 0.35rem; }
      .recipe-fact__value { font-size: 1.25rem; font-weight: 800; color: var(--ink-primary); }
      .recipe-ingredient { display: flex; justify-content: space-between; gap: 1rem; padding: 0.75rem 0; border-bottom: 1px solid var(--border-faint); }
      .recipe-step { display: grid; grid-template-columns: 2.25rem 1fr; gap: 1rem; padding: 1rem 0; border-bottom: 1px solid var(--border-faint); }
      .recipe-step__number { width: 2.25rem; height: 2.25rem; border-radius: 50%; background: var(--green-50); color: var(--green-700); font-weight: 800; display: flex; align-items: center; justify-content: center; }
      .recipe-hero-image { position: relative; }
      .recipe-macro-bar { height: 6px; background: var(--surface-subtle); border-radius: 100px; overflow: hidden; margin-bottom: 0.5rem; }
    `],
    template: `
    @if (loading()) {
      <section style="min-height: 70vh; padding: 10rem 2rem; text-align: center; background: var(--surface-base);" aria-busy="true">
        <p class="type-body">Loading recipe…</p>
      </section>
    } @else if (notFound()) {
      <section style="min-height: 70vh; padding: 10rem 2rem; text-align: center; background: var(--surface-base);">
        <h1 class="type-heading" style="margin-bottom: 0.75rem;">We could not find that recipe</h1>
        <p class="type-body" style="margin-bottom: 1.5rem;">It may have been renamed or removed.</p>
        <a routerLink="/recipes" class="btn-green" style="display: inline-flex;">Browse all recipes</a>
      </section>
    } @else {
    @if (recipe(); as r) {
      <div style="min-height: 100vh; background: var(--surface-base);">
        <section class="relative overflow-hidden" style="padding: 8rem 2rem 4rem;">
          <div class="dot-grid-section" aria-hidden="true"></div>
          <fb-particle-field density="sparse" variant="light" />

          <div class="relative z-10" style="max-width: 1280px; margin: 0 auto;">
            <nav class="flex items-center gap-2 mb-8" aria-label="Breadcrumb" fbReveal="up">
              <a routerLink="/recipes" class="nav-link" style="font-size: 0.875rem;">Recipes</a>
              <span aria-hidden="true" style="color: var(--ink-tertiary);">/</span>
              <span style="font-size: 0.875rem; color: var(--ink-secondary); font-weight: 500;" aria-current="page">{{ r.name }}</span>
            </nav>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
              <div fbReveal="left">
                <span class="type-overline" style="display: block; margin-bottom: 1rem;">{{ r.cuisine || 'Recipe' }}</span>
                <h1 class="type-display" style="margin-bottom: 1.25rem; line-height: 1.1;">{{ r.name }}</h1>
                <p class="type-body" style="font-size: 1.125rem; color: var(--ink-secondary); margin-bottom: 2rem;">
                  {{ r.description }}
                </p>

                @if (facts().length > 0) {
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                    @for (fact of facts(); track fact.label) {
                      <div class="card-stat recipe-fact">
                        <span class="recipe-fact__label">{{ fact.label }}</span>
                        <span class="recipe-fact__value">{{ fact.value }}</span>
                      </div>
                    }
                  </div>
                }

                <div class="flex flex-wrap gap-2 mb-8">
                  @for (tag of r.dietaryTags; track tag) {
                    <span class="tag tag-green">{{ tag }}</span>
                  }
                </div>

                <div class="flex flex-wrap gap-3">
                  <button type="button" class="btn-green" [disabled]="saving()" [attr.aria-pressed]="isSaved()" (click)="toggleSaved()">
                    {{ isSaved() ? 'Saved ♥' : 'Save recipe' }}
                  </button>
                  <a [routerLink]="planLink().link" class="btn-outline">{{ planLink().label }}</a>
                </div>
              </div>

              <div class="recipe-hero-image" fbReveal="right">
                <div class="card" style="padding: 0; overflow: hidden; border-radius: 2rem;">
                  <img [src]="r.imageUrl || 'assets/images/optimized/african-dish.webp'"
                       [alt]="r.imageUrl ? r.name : ''" width="640" height="480" decoding="async"
                       style="width: 100%; aspect-ratio: 4/3; object-fit: cover; display: block;">
                </div>
                @if (!r.imageUrl) {
                  <p class="type-body-s" style="margin-top: 0.5rem; text-align: right;">Illustrative photo</p>
                }
              </div>
            </div>
          </div>
        </section>

        <section style="max-width: 1280px; margin: 0 auto; padding: 0 2rem 8rem;">
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div class="lg:col-span-5">
              <h2 class="type-title" style="margin-bottom: 1rem; font-size: 1.5rem;">Ingredients</h2>
              @if (r.ingredients.length > 0) {
                <ul style="list-style: none; padding: 0; margin: 0;">
                  @for (ingredient of r.ingredients; track $index) {
                    <li class="recipe-ingredient type-body">
                      <span>
                        {{ ingredient.name }}
                        @if (ingredient.isAllergen) {
                          <span class="tag" style="margin-left: 0.375rem; font-size: 0.6875rem;">Allergen</span>
                        }
                      </span>
                      <span style="color: var(--ink-secondary); white-space: nowrap;">{{ amount(ingredient) }}</span>
                    </li>
                  }
                </ul>
              } @else {
                <p class="type-body">The ingredient list for this recipe is being prepared.</p>
              }

              @if (r.allergens.length > 0) {
                <div class="card-inset" style="margin-top: 1.5rem;">
                  <p class="type-overline" style="margin-bottom: 0.375rem;">Contains</p>
                  <p class="type-body-s">{{ r.allergens.join(', ') }}</p>
                </div>
              }
            </div>

            <div class="lg:col-span-7">
              <h2 class="type-title" style="margin-bottom: 1rem; font-size: 1.5rem;">Method</h2>
              @if (r.steps.length > 0) {
                <ol style="list-style: none; padding: 0; margin: 0;">
                  @for (step of r.steps; track i; let i = $index) {
                    <li class="recipe-step">
                      <span class="recipe-step__number" aria-hidden="true">{{ i + 1 }}</span>
                      <div>
                        <p class="type-body" style="line-height: 1.7;">{{ step.instruction }}</p>
                        @if (step.chefTip) {
                          <p class="type-body-s" style="margin-top: 0.5rem;"><strong>Tip:</strong> {{ step.chefTip }}</p>
                        }
                      </div>
                    </li>
                  }
                </ol>
              } @else {
                <p class="type-body">The method for this recipe is being prepared.</p>
              }

              @if (r.hasNutrition) {
                <h2 class="type-title" style="margin: 3rem 0 1rem; font-size: 1.5rem;">Nutrition per serving</h2>
                <div class="card" style="padding: 2rem;">
                  <div class="grid grid-cols-3 gap-8">
                    @for (macro of macros(); track macro.label) {
                      <div>
                        <span style="display: block; font-size: 0.875rem; color: var(--ink-secondary); margin-bottom: 0.5rem;">{{ macro.label }}</span>
                        <div class="recipe-macro-bar" aria-hidden="true">
                          <div [style.width.%]="macro.share" [style.background]="macro.colour" style="height: 100%;"></div>
                        </div>
                        <span style="font-weight: 700; color: var(--ink-primary);">{{ macro.grams }}g</span>
                      </div>
                    }
                  </div>
                  @if (r.nutritionEstimated) {
                    <p class="type-body-s" style="margin-top: 1.25rem; color: var(--ink-secondary);">
                      Estimated from the ingredients for one of {{ r.servings }} servings. Your portion and brands will change the real figures.
                    </p>
                  }
                </div>
              } @else {
                <div class="card-inset" style="margin-top: 3rem;">
                  <p class="type-overline" style="margin-bottom: 0.375rem;">Nutrition facts</p>
                  <p class="type-body-s">Calories and macros for this recipe are being added. You can still log it by hand in Health Tracking.</p>
                </div>
              }
            </div>
          </div>
        </section>
      </div>
    }
    }
  `
})
export class RecipeDetailComponent implements OnInit {
    private route = inject(ActivatedRoute);
    private router = inject(Router);
    private recipeService = inject(RecipeService);
    private seoService = inject(SeoService);
    private authService = inject(AuthService);
    private toastService = inject(ToastService);

    readonly recipe = signal<Recipe | null>(null);
    readonly loading = signal(true);
    readonly notFound = signal(false);
    readonly saving = signal(false);

    readonly isSaved = computed(() => {
        const recipe = this.recipe();
        return !!recipe && this.recipeService.favoriteIds().has(recipe.id);
    });

    /** Only the facts we actually have, so the page never shows a zero or a blank. */
    readonly facts = computed(() => {
        const recipe = this.recipe();
        if (!recipe) {
            return [];
        }

        const facts: { label: string; value: string }[] = [];
        if (recipe.hasNutrition && recipe.calories > 0) facts.push({ label: 'Calories', value: `${recipe.calories}` });
        if (recipe.hasNutrition && recipe.proteinG > 0) facts.push({ label: 'Protein', value: `${recipe.proteinG}g` });
        if (recipe.prepTimeMinutes > 0) facts.push({ label: 'Prep', value: `${recipe.prepTimeMinutes} min` });
        if (recipe.cookTimeMinutes > 0) facts.push({ label: 'Cook', value: `${recipe.cookTimeMinutes} min` });
        if (recipe.servings > 0) facts.push({ label: 'Serves', value: `${recipe.servings}` });
        if (recipe.difficulty) facts.push({ label: 'Level', value: recipe.difficulty.charAt(0).toUpperCase() + recipe.difficulty.slice(1) });
        return facts.slice(0, 4);
    });

    readonly macros = computed(() => {
        const recipe = this.recipe();
        if (!recipe) {
            return [];
        }

        const total = recipe.carbsG + recipe.proteinG + recipe.fatG;
        const share = (grams: number) => total > 0 ? (grams / total) * 100 : 0;
        return [
            { label: 'Carbohydrates', grams: recipe.carbsG, share: share(recipe.carbsG), colour: '#0ea5e9' },
            { label: 'Protein', grams: recipe.proteinG, share: share(recipe.proteinG), colour: 'var(--green-600)' },
            { label: 'Fat', grams: recipe.fatG, share: share(recipe.fatG), colour: '#f59e0b' }
        ];
    });

    readonly planLink = computed(() => this.authService.user()
        ? { label: 'Plan my week', link: '/meal-planner' }
        : { label: 'Create a free account', link: '/auth/register' });

    ngOnInit() {
        const slug = this.route.snapshot.paramMap.get('slug');
        if (!slug) {
            this.loading.set(false);
            this.notFound.set(true);
            return;
        }

        this.recipeService.getRecipeBySlug(slug).subscribe({
            next: (res) => {
                this.recipe.set(res.data);
                this.loading.set(false);
                this.seoService.setRecipeMeta(res.data);
            },
            error: () => {
                this.loading.set(false);
                this.notFound.set(true);
                this.seoService.setPageMeta({
                    title: 'Recipe not found',
                    description: 'This recipe could not be found.',
                    url: `/recipes/${slug}`,
                    noindex: true
                });
            }
        });

        if (this.authService.user()) {
            this.recipeService.loadFavoriteIds().subscribe({ error: () => undefined });
        }
    }

    /** "2 cups", "about 3 tbsp" for an estimate, or nothing when the amount is not known. */
    amount(ingredient: RecipeIngredient): string {
        return formatIngredientAmount(ingredient);
    }

    toggleSaved(): void {
        const recipe = this.recipe();
        if (!recipe || this.saving()) {
            return;
        }

        if (!this.authService.user()) {
            this.toastService.info('Sign in to save recipes.');
            void this.router.navigate(['/auth/login'], { queryParams: { redirect: `/recipes/${recipe.slug}` } });
            return;
        }

        const wasSaved = this.isSaved();
        const request = wasSaved
            ? this.recipeService.removeFavorite(recipe.id)
            : this.recipeService.addFavorite(recipe.id);

        this.saving.set(true);
        request.subscribe({
            next: () => {
                this.saving.set(false);
                this.toastService.success(wasSaved ? 'Removed from saved recipes.' : 'Saved to your recipes.');
            },
            error: (error) => {
                this.saving.set(false);
                this.toastService.error(error?.error?.errors?.[0] ?? 'Could not update your saved recipes.');
            }
        });
    }
}
