import { Component, OnInit, signal, inject, computed } from '@angular/core';
import { CommonModule, NgOptimizedImage, ViewportScroller } from '@angular/common';
import { RecipeService, Recipe, MEAL_TYPES, MealType } from '../../../../core/services/recipe.service';
import { Router, RouterModule } from '@angular/router';
import { ToastService } from '../../../../core/services/toast.service';
import { SeoService } from '../../../../core/services/seo.service';
import { AuthService } from '../../../../core/services/auth.service';

type RecipeViewMode = 'cards' | 'list';

@Component({
    selector: 'app-recipe-list',
    imports: [CommonModule, NgOptimizedImage, RouterModule],
    template: `
    <div class="page">
      <div class="page__inner">
        <header class="page__header">
          <h1 class="type-display">Nigerian recipes</h1>
          <p class="type-body page__lede">
            Home-cooked dishes with ingredients, allergens and step-by-step methods. Nutrition facts are being added recipe by recipe.
          </p>
        </header>

        <div class="recipe-toolbar">
          <p class="type-body-s" style="margin: 0;">
            {{ savedOnly() ? total() + ' saved' : 'Showing ' + visibleRangeStart() + '–' + visibleRangeEnd() + ' of ' + total() }}
            @if (browseCap() && !savedOnly()) {
              · your plan shows the first {{ browseCap() }}
            }
          </p>

          <div class="flex flex-wrap items-center gap-2">
            <button type="button" class="view-mode-button" [class.view-mode-button-active]="savedOnly()"
              [attr.aria-pressed]="savedOnly()" (click)="toggleSavedOnly()">
              Saved
            </button>
            <div class="view-mode-group" role="group" aria-label="Layout">
              @for (option of viewOptions; track option.value) {
                <button
                  type="button"
                  (click)="setViewMode(option.value)"
                  class="view-mode-button"
                  [attr.aria-pressed]="viewMode() === option.value"
                  [class.view-mode-button-active]="viewMode() === option.value">
                  {{ option.label }}
                </button>
              }
            </div>
          </div>
        </div>

        @if (!savedOnly()) {
          <div class="meal-filter" role="group" aria-label="Meal">
            <button type="button" class="view-mode-button" [class.view-mode-button-active]="!mealType()"
              [attr.aria-pressed]="!mealType()" (click)="setMealType(null)">All</button>
            @for (type of mealTypes; track type.value) {
              <button type="button" class="view-mode-button" [class.view-mode-button-active]="mealType() === type.value"
                [attr.aria-pressed]="mealType() === type.value" (click)="setMealType(type.value)">{{ type.label }}</button>
            }
          </div>
        }

        @if (loading()) {
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            @for (i of skeletonItems; track i) {
              <div class="skeleton" style="height: 360px;"></div>
            }
          </div>
        } @else if (recipes().length === 0) {
          <div class="card flex flex-col items-center justify-center text-center" style="padding: 4rem 2rem;">
            <h2 class="type-heading" style="margin-bottom: 0.5rem;">{{ savedOnly() ? 'No saved recipes yet' : mealType() ? 'No ' + mealTypeLabel() + ' recipes yet' : 'No recipes yet' }}</h2>
            <p class="type-body" style="margin-bottom: 2rem;">{{ savedOnly() ? 'Tap the heart on any recipe to keep it here.' : 'Recipes will appear here as they are added. Chef Kora can suggest one now.' }}</p>
            <a routerLink="/recipe-chat" class="btn-green">Ask Chef Kora</a>
          </div>
        } @else {
          @if (viewMode() === 'cards') {
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              @for (recipe of recipes(); track recipe.id) {
                <article class="cursor-pointer card card-hover" style="padding: 0; overflow: hidden;"
                  [routerLink]="['/recipes', recipe.slug]">
                  <div class="relative recipe-card-image-wrap">
                    @if (recipe.imageUrl) {
                      <img [ngSrc]="recipe.imageUrl" fill [alt]="recipe.name"
                        style="object-fit: cover;">
                    } @else {
                      <div class="recipe-image-fallback">Meal</div>
                    }

                    <div class="recipe-tag-overlay">
                      @for (tag of recipe.dietaryTags.slice(0, 2); track tag) {
                        <span class="tag recipe-tag-chip">{{ tag }}</span>
                      }
                    </div>

                    <button type="button" class="recipe-save-button card-glass"
                      [class.recipe-save-button-active]="isSaved(recipe)"
                      [attr.aria-pressed]="isSaved(recipe)"
                      [attr.aria-label]="(isSaved(recipe) ? 'Remove ' : 'Save ') + recipe.name"
                      [disabled]="savingRecipeId() === recipe.id"
                      (click)="toggleSaved(recipe, $event)">
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"
                        [attr.fill]="isSaved(recipe) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2"
                        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                      </svg>
                    </button>
                  </div>

                  <div style="padding: 1.25rem;">
                    <div class="flex items-start justify-between gap-3" style="margin-bottom: 0.625rem;">
                      <h3 class="recipe-title">{{ recipe.name }}</h3>
                      <span class="tag recipe-cuisine-tag">{{ recipe.cuisine }}</span>
                    </div>
                    <p class="type-body-s recipe-description-clamp">
                      {{ recipe.description }}
                    </p>
                    <div class="recipe-stat-row">
                      <span>{{ primaryStat(recipe) }}</span>
                      <span class="recipe-dot"></span>
                      <span>{{ secondaryStat(recipe) }}</span>
                    </div>
                  </div>
                </article>
              }
            </div>
          }

          @if (viewMode() === 'list') {
            <div class="space-y-4">
              @for (recipe of recipes(); track recipe.id) {
                <article class="card card-hover recipe-list-item" [routerLink]="['/recipes', recipe.slug]">
                  <div class="recipe-list-image-wrap">
                    @if (recipe.imageUrl) {
                      <img [ngSrc]="recipe.imageUrl" fill [alt]="recipe.name" style="object-fit: cover;">
                    } @else {
                      <div class="recipe-image-fallback">Soup</div>
                    }
                  </div>

                  <div class="recipe-list-content">
                    <div class="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 class="recipe-title" style="margin-bottom: 0.4rem;">{{ recipe.name }}</h3>
                        <p class="type-body-s" style="margin: 0; color: var(--ink-secondary);">
                          {{ recipe.cuisine }} cuisine
                        </p>
                      </div>
                      <div class="flex flex-wrap gap-2">
                        @for (tag of recipe.dietaryTags.slice(0, 3); track tag) {
                          <span class="tag recipe-cuisine-tag">{{ tag }}</span>
                        }
                      </div>
                    </div>

                    <p class="type-body" style="margin: 1rem 0 1.25rem;">
                      {{ recipe.description }}
                    </p>

                    <div class="recipe-list-stats">
                      <div><span class="type-body-s">Calories</span><strong>{{ nutritionValue(recipe, recipe.calories) }}</strong></div>
                      <div><span class="type-body-s">Protein</span><strong>{{ nutritionValue(recipe, recipe.proteinG, 'g') }}</strong></div>
                      <div><span class="type-body-s">Carbs</span><strong>{{ nutritionValue(recipe, recipe.carbsG, 'g') }}</strong></div>
                      <div><span class="type-body-s">Fat</span><strong>{{ nutritionValue(recipe, recipe.fatG, 'g') }}</strong></div>
                    </div>
                  </div>
                </article>
              }
            </div>
          }

          <div class="pagination-shell" [hidden]="savedOnly()">
            <div class="type-body-s" style="margin: 0;">
              Showing {{ visibleRangeStart() }}-{{ visibleRangeEnd() }} of {{ total() }} recipes
            </div>

            <div class="pagination-controls">
              <button type="button" class="pagination-button" (click)="goToPreviousPage()" [disabled]="page() === 1">
                Previous
              </button>

              @for (pageNumber of pageNumbers(); track pageNumber) {
                <button
                  type="button"
                  class="pagination-button"
                  [class.pagination-button-active]="pageNumber === page()"
                  (click)="goToPage(pageNumber)">
                  {{ pageNumber }}
                </button>
              }

              <button
                type="button"
                class="pagination-button"
                (click)="goToNextPage()"
                [disabled]="page() === totalPages()">
                Next
              </button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
    styles: [`
      :host { display: block; }
      /* One row; scrolls sideways on narrow screens instead of wrapping. */
      .meal-filter {
        display: flex;
        gap: 0.375rem;
        margin: -0.5rem 0 1.5rem;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .meal-filter::-webkit-scrollbar { display: none; }
      .meal-filter .view-mode-button { flex: none; }
    `]
})
export class RecipeListComponent implements OnInit {
  private recipeService = inject(RecipeService);
  private seoService = inject(SeoService);
  private viewportScroller = inject(ViewportScroller);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private router = inject(Router);

  readonly viewOptions: Array<{ value: RecipeViewMode; label: string }> = [
    { value: 'cards', label: 'Grid' },
    { value: 'list', label: 'List' }
  ];
  readonly skeletonItems = [1, 2, 3, 4, 5, 6];
  readonly recipes = signal<Recipe[]>([]);
  readonly loading = signal(true);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(12);
  readonly browseCap = signal<number | null>(null);
  readonly viewMode = signal<RecipeViewMode>('cards');

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  readonly visibleRangeStart = computed(() => this.total() === 0 ? 0 : ((this.page() - 1) * this.pageSize()) + 1);
  readonly visibleRangeEnd = computed(() => Math.min(this.page() * this.pageSize(), this.total()));
  readonly pageNumbers = computed(() => {
    const totalPages = this.totalPages();
    const currentPage = this.page();
    const start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, start + 4);
    const adjustedStart = Math.max(1, end - 4);

    return Array.from({ length: end - adjustedStart + 1 }, (_, index) => adjustedStart + index);
  });

  readonly savingRecipeId = signal<string | null>(null);
  readonly savedOnly = signal(false);
  readonly mealTypes = MEAL_TYPES;
  /** The meal-type filter, or null for every recipe. */
  readonly mealType = signal<MealType | null>(null);
  readonly mealTypeLabel = computed(() => MEAL_TYPES.find(type => type.value === this.mealType())?.label.toLowerCase() ?? '');

  /** Shows only recipes labelled with [type] (null for all) and goes back to the first page. */
  setMealType(type: MealType | null): void {
    if (this.mealType() === type) {
      return;
    }

    this.mealType.set(type);
    this.page.set(1);
    this.loadRecipes();
  }

  /** First line under a recipe: calories when we have them, otherwise the cooking time. */
  primaryStat(recipe: Recipe): string {
    if (recipe.hasNutrition && recipe.calories > 0) {
      return `${recipe.calories} kcal`;
    }

    const minutes = recipe.prepTimeMinutes + recipe.cookTimeMinutes;
    return minutes > 0 ? `${minutes} min` : 'Step-by-step recipe';
  }

  /** Second line under a recipe: protein when we have it, otherwise the difficulty. */
  secondaryStat(recipe: Recipe): string {
    if (recipe.hasNutrition && recipe.proteinG > 0) {
      return `${recipe.proteinG}g protein`;
    }

    if (recipe.difficulty) {
      return recipe.difficulty.charAt(0).toUpperCase() + recipe.difficulty.slice(1);
    }

    return `${recipe.ingredients.length} ingredients`;
  }

  /** A nutrition figure, or a dash when the recipe has no nutrition data yet. */
  nutritionValue(recipe: Recipe, value: number, unit = ''): string {
    return recipe.hasNutrition ? `${value}${unit}` : '–';
  }

  isSaved(recipe: Recipe): boolean {
    return this.recipeService.isFavorite(recipe.id);
  }

  toggleSaved(recipe: Recipe, event: Event): void {
    // The card itself is a link to the recipe, so keep this click from navigating.
    event.preventDefault();
    event.stopPropagation();

    if (!this.authService.user()) {
      this.toastService.info('Sign in to save recipes.');
      void this.router.navigate(['/auth/login'], { queryParams: { redirect: '/recipes' } });
      return;
    }

    const wasSaved = this.isSaved(recipe);
    const request = wasSaved
      ? this.recipeService.removeFavorite(recipe.id)
      : this.recipeService.addFavorite(recipe.id);

    this.savingRecipeId.set(recipe.id);
    request.subscribe({
      next: () => {
        this.savingRecipeId.set(null);
        this.toastService.success(wasSaved ? 'Removed from saved recipes.' : 'Saved to your recipes.');
      },
      error: (error) => {
        this.savingRecipeId.set(null);
        this.toastService.error(error?.error?.errors?.[0] ?? 'Could not update your saved recipes.');
      }
    });
  }

  ngOnInit() {
    if (this.authService.user()) {
      this.recipeService.loadFavoriteIds().subscribe({ error: () => undefined });
    }

    this.seoService.setPageMeta({
      title: 'Nigerian Recipes with Ingredients and Step-by-Step Instructions',
      description: 'Browse authentic Nigerian recipes with ingredients, allergens and step-by-step instructions. Save your favourites and plan your week with FoodBot.',
      url: '/recipes'
    });
    this.loadRecipes();
  }

  setViewMode(mode: RecipeViewMode): void {
    this.viewMode.set(mode);
  }

  goToPage(pageNumber: number): void {
    if (pageNumber < 1 || pageNumber > this.totalPages() || pageNumber === this.page()) {
      return;
    }

    this.page.set(pageNumber);
    this.loadRecipes();
  }

  goToPreviousPage(): void {
    this.goToPage(this.page() - 1);
  }

  goToNextPage(): void {
    this.goToPage(this.page() + 1);
  }


  /** Switches between the full library and the signed-in user's saved recipes. */
  toggleSavedOnly(): void {
    if (!this.authService.user()) {
      this.toastService.info('Sign in to see your saved recipes.');
      void this.router.navigate(['/auth/login'], { queryParams: { redirect: '/recipes' } });
      return;
    }

    this.savedOnly.update(current => !current);
    this.page.set(1);
    this.loadRecipes();
  }

  private loadSavedRecipes(): void {
    this.loading.set(true);
    this.recipeService.getFavorites().subscribe({
      next: (recipes) => {
        this.recipes.set(recipes);
        this.total.set(recipes.length);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toastService.error('Could not load your saved recipes.');
      }
    });
  }

  private loadRecipes(): void {
    if (this.savedOnly()) {
      this.loadSavedRecipes();
      return;
    }

    this.loading.set(true);
    this.recipeService.getRecipes(this.page(), this.pageSize(), [], this.mealType()).subscribe({
      next: (res) => {
        this.recipes.set(res.data);
        this.total.set(res.meta.total);
        this.browseCap.set(this.authService.user() ? (res.meta.browseCap ?? null) : null);
        this.loading.set(false);
        this.viewportScroller.scrollToPosition([0, 0]);
      },
      error: () => this.loading.set(false)
    });
  }
}
