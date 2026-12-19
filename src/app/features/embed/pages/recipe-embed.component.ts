import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Recipe, RecipeIngredient, RecipeService, formatIngredientAmount } from '../../../core/services/recipe.service';
import { foodbotLink, readEmbedOptions, reportEmbedHeight } from '../embed-host';

/** Embeddable recipe card: one dish with its ingredients and method. */
@Component({
  selector: 'app-recipe-embed',
  styleUrls: ['./embed.css', './recipe-embed.component.css'],
  template: `
    <section class="fb-embed" [style.--fb-embed-accent]="options.accent">
      @if (recipe(); as r) {
        <header class="fb-embed__header">
          <div>
            <p class="fb-embed__eyebrow">{{ r.cuisine || 'Recipe' }}</p>
            <h1 class="fb-embed__title">{{ r.name }}</h1>
          </div>
          @if (options.testMode) {
            <span class="fb-embed__test">Test mode</span>
          }
        </header>

        @if (r.description) {
          <p class="fb-embed__text">{{ r.description }}</p>
        }

        @if (facts(r).length > 0) {
          <ul class="fb-embed__facts">
            @for (fact of facts(r); track fact) {
              <li>{{ fact }}</li>
            }
          </ul>
        }

        <h2 class="fb-embed__subtitle">Ingredients</h2>
        <ul class="fb-embed__list">
          @for (ingredient of r.ingredients; track $index) {
            <li>
              <span>{{ ingredient.name }}</span>
              @if (ingredient.quantity > 0) {
                <span class="fb-embed__muted">{{ amount(ingredient) }}</span>
              }
            </li>
          }
        </ul>

        <h2 class="fb-embed__subtitle">Method</h2>
        <ol class="fb-embed__steps">
          @for (step of r.steps; track $index) {
            <li>{{ step.instruction }}</li>
          }
        </ol>

        <footer class="fb-embed__footer">
          <a class="fb-embed__cta" [href]="recipeLink(r)" target="_blank" rel="noopener">Open in FoodBot</a>
          <p class="fb-embed__small"><a [href]="homeLink" target="_blank" rel="noopener">Powered by FoodBot</a></p>
        </footer>
      } @else if (failed()) {
        <p class="fb-embed__hint">This recipe could not be loaded.</p>
      } @else {
        <p class="fb-embed__hint" aria-busy="true">Loading recipe…</p>
      }
    </section>
  `
})
export class RecipeEmbedComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly recipeService = inject(RecipeService);

  readonly options = readEmbedOptions();
  readonly homeLink = foodbotLink('/', this.options);
  readonly recipe = signal<Recipe | null>(null);
  readonly failed = signal(false);

  constructor() {
    reportEmbedHeight();
  }

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug');
    if (!slug) {
      this.failed.set(true);
      return;
    }

    this.recipeService.getRecipeBySlug(slug).subscribe({
      next: (res) => this.recipe.set(res.data),
      error: () => this.failed.set(true)
    });
  }

  recipeLink(recipe: Recipe): string {
    return foodbotLink(`/recipes/${recipe.slug}`, this.options);
  }

  amount(ingredient: RecipeIngredient): string {
    return formatIngredientAmount(ingredient);
  }

  /** Only the facts the recipe really has. */
  facts(recipe: Recipe): string[] {
    const minutes = recipe.prepTimeMinutes + recipe.cookTimeMinutes;
    return [
      recipe.hasNutrition && recipe.calories > 0 ? `${recipe.nutritionEstimated ? 'About ' : ''}${recipe.calories} kcal a serving` : null,
      minutes > 0 ? `${minutes} min` : null,
      recipe.servings > 0 ? `Serves ${recipe.servings}` : null,
      recipe.allergens.length > 0 ? `Contains ${recipe.allergens.join(', ').toLowerCase()}` : null
    ].filter((fact): fact is string => fact !== null);
  }
}
