import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface RecipeIngredient {
  group: string | null;
  name: string;
  quantity: number;
  unit: string;
  /** True when the recipe did not state an amount and this one is an estimate. */
  quantityEstimated: boolean;
  isAllergen: boolean;
  substitutes: string[];
}

export interface RecipeStep {
  order: number;
  instruction: string;
  durationMin: number | null;
  chefTip: string | null;
}

export interface Recipe {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl?: string;
  cuisine: string;
  difficulty: string;
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  dietaryTags: string[];
  /** When the dish is eaten: breakfast, lunch, dinner, snack, dessert or drink. Empty when not labelled. */
  mealTypes: MealType[];
  allergens: string[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** False when the recipe has no nutrition figures yet, so the UI can avoid showing zeros. */
  hasNutrition: boolean;
  /** True when servings and nutrition are estimates, not measured values. */
  nutritionEstimated: boolean;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'dessert' | 'drink';

/** The meal-type filters, in the order the recipe library shows them. */
export const MEAL_TYPES: ReadonlyArray<{ value: MealType; label: string }> = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snacks' },
  { value: 'dessert', label: 'Desserts' },
  { value: 'drink', label: 'Drinks' }
];

const MEAL_TYPE_VALUES = new Set<string>(MEAL_TYPES.map(type => type.value));

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    browseCap?: number | null;
    browseLimited?: boolean;
  };
}

export interface FavoritesMeta {
  count: number;
  limit: number | null;
  unlimited: boolean;
}

type ApiRecord = Record<string, any>;

@Injectable({
  providedIn: 'root'
})
export class RecipeService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/recipes`;

  /** Ids of the signed-in user's saved recipes. Empty until loadFavoriteIds() has run. */
  readonly favoriteIds = signal<ReadonlySet<string>>(new Set());
  readonly favoritesMeta = signal<FavoritesMeta | null>(null);

  getRecipes(page = 1, pageSize = 12, tags: string[] = [], mealType: MealType | null = null): Observable<PaginatedResponse<Recipe>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    if (mealType) {
      params = params.set('mealType', mealType);
    }

    tags.forEach(tag => {
      params = params.append('tags', tag);
    });

    return this.http.get<PaginatedResponse<ApiRecord>>(this.apiUrl, { params }).pipe(
      map(res => ({ ...res, data: (res.data ?? []).map(normalizeRecipe) }))
    );
  }

  getRecipeBySlug(slug: string): Observable<{ success: boolean; data: Recipe }> {
    return this.http.get<{ success: boolean; data: ApiRecord }>(`${this.apiUrl}/${slug}`).pipe(
      map(res => ({ ...res, data: normalizeRecipe(res.data) }))
    );
  }

  searchRecipes(query: string, limit = 20): Observable<{ success: boolean; data: Recipe[]; meta?: { browseCap?: number | null; browseLimited?: boolean } }> {
    const params = new HttpParams()
      .set('q', query)
      .set('limit', limit.toString());

    return this.http.get<{ success: boolean; data: ApiRecord[]; meta?: { browseCap?: number | null; browseLimited?: boolean } }>(`${this.apiUrl}/search`, { params }).pipe(
      map(res => ({ ...res, data: (res.data ?? []).map(normalizeRecipe) }))
    );
  }

  /** The signed-in user's saved recipes, most recently saved first. */
  getFavorites(): Observable<Recipe[]> {
    return this.http.get<{ success: boolean; data: ApiRecord[]; meta?: FavoritesMeta }>(`${this.apiUrl}/favorites`).pipe(
      tap(res => this.favoritesMeta.set(res.meta ?? null)),
      map(res => (res.data ?? []).map(normalizeRecipe)),
      tap(recipes => this.favoriteIds.set(new Set(recipes.map(recipe => recipe.id))))
    );
  }

  /** Loads which recipes are saved, so lists can show the saved state. Requires sign-in. */
  loadFavoriteIds(): Observable<string[]> {
    return this.http.get<{ success: boolean; data: string[]; meta?: FavoritesMeta }>(`${this.apiUrl}/favorites/ids`).pipe(
      tap(res => this.favoritesMeta.set(res.meta ?? null)),
      map(res => res.data ?? []),
      tap(ids => this.favoriteIds.set(new Set(ids)))
    );
  }

  isFavorite(recipeId: string): boolean {
    return this.favoriteIds().has(recipeId);
  }

  addFavorite(recipeId: string): Observable<unknown> {
    return this.http.put<{ success: boolean; meta?: FavoritesMeta }>(`${this.apiUrl}/${recipeId}/favorite`, {}).pipe(
      tap(res => {
        this.favoritesMeta.set(res.meta ?? null);
        this.favoriteIds.update(ids => new Set(ids).add(recipeId));
      })
    );
  }

  removeFavorite(recipeId: string): Observable<unknown> {
    return this.http.delete<{ success: boolean; meta?: FavoritesMeta }>(`${this.apiUrl}/${recipeId}/favorite`).pipe(
      tap(res => {
        this.favoritesMeta.set(res.meta ?? null);
        this.favoriteIds.update(ids => {
          const next = new Set(ids);
          next.delete(recipeId);
          return next;
        });
      })
    );
  }

  clearFavorites(): void {
    this.favoriteIds.set(new Set());
    this.favoritesMeta.set(null);
  }
}

/**
 * The API returns nutrition nested under `nutrition` and times as `prepTimeMin` / `cookTimeMin`.
 * This flattens a recipe into the shape the pages use, and tolerates missing fields.
 */
export function normalizeRecipe(api: ApiRecord): Recipe {
  const nutrition = api?.['nutrition'] ?? {};
  const calories = toNumber(nutrition.calories ?? api?.['calories']);
  const proteinG = toNumber(nutrition.proteinG ?? api?.['proteinG']);
  const carbsG = toNumber(nutrition.carbsG ?? api?.['carbsG']);
  const fatG = toNumber(nutrition.fatG ?? api?.['fatG']);

  return {
    id: String(api?.['id'] ?? ''),
    name: api?.['name'] ?? '',
    slug: api?.['slug'] ?? '',
    description: api?.['description'] ?? '',
    imageUrl: api?.['imageUrl'] || undefined,
    cuisine: api?.['cuisine'] ?? '',
    difficulty: api?.['difficulty'] ?? '',
    servings: toNumber(api?.['servings']),
    prepTimeMinutes: toNumber(api?.['prepTimeMin'] ?? api?.['prepTimeMinutes']),
    cookTimeMinutes: toNumber(api?.['cookTimeMin'] ?? api?.['cookTimeMinutes']),
    dietaryTags: Array.isArray(api?.['dietaryTags']) ? api['dietaryTags'] : [],
    mealTypes: Array.isArray(api?.['mealTypes'])
      ? api['mealTypes'].filter((type: unknown): type is MealType => typeof type === 'string' && MEAL_TYPE_VALUES.has(type))
      : [],
    allergens: Array.isArray(api?.['allergens']) ? api['allergens'] : [],
    ingredients: (Array.isArray(api?.['ingredients']) ? api['ingredients'] : []).map((ingredient: ApiRecord) => ({
      group: ingredient?.['group'] ?? null,
      name: ingredient?.['name'] ?? '',
      quantity: toNumber(ingredient?.['quantity']),
      unit: ingredient?.['unit'] ?? '',
      quantityEstimated: !!ingredient?.['quantityEstimated'],
      isAllergen: !!ingredient?.['isAllergen'],
      substitutes: Array.isArray(ingredient?.['substitutes']) ? ingredient['substitutes'] : []
    })),
    steps: (Array.isArray(api?.['steps']) ? api['steps'] : [])
      .map((step: ApiRecord) => ({
        order: toNumber(step?.['order']),
        instruction: step?.['instruction'] ?? '',
        durationMin: step?.['durationMin'] ? toNumber(step['durationMin']) : null,
        chefTip: step?.['tips']?.['chefTip'] ?? null
      }))
      .filter((step: RecipeStep) => step.instruction.trim().length > 0)
      .sort((a: RecipeStep, b: RecipeStep) => a.order - b.order),
    calories,
    proteinG,
    carbsG,
    fatG,
    hasNutrition: calories > 0 || proteinG > 0 || carbsG > 0 || fatG > 0,
    nutritionEstimated: !!api?.['nutritionEstimated']
  };
}

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.33': '⅓', '0.5': '½', '0.67': '⅔', '0.75': '¾' };

/** "2", "½" or "1½": cooks read fractions more easily than 0.5 or 1.5. */
export function formatQuantity(quantity: number): string {
  const whole = Math.floor(quantity);
  const fraction = FRACTIONS[String(Math.round((quantity - whole) * 100) / 100)];
  if (fraction) {
    return whole > 0 ? `${whole}${fraction}` : fraction;
  }

  return String(Math.round(quantity * 100) / 100);
}

/** "2 cups", "about 3 tbsp" for an estimate, or nothing when the amount is not known. */
export function formatIngredientAmount(ingredient: Pick<RecipeIngredient, 'quantity' | 'unit' | 'quantityEstimated'>): string {
  if (!(ingredient.quantity > 0)) {
    return '';
  }

  const amount = `${formatQuantity(ingredient.quantity)} ${ingredient.unit ?? ''}`.trim();
  return ingredient.quantityEstimated ? `about ${amount}` : amount;
}

function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
