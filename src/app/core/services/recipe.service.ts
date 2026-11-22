import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface RecipeIngredient {
  group: string | null;
  name: string;
  quantity: number;
  unit: string;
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
  allergens: string[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** False when the recipe has no nutrition figures yet, so the UI can avoid showing zeros. */
  hasNutrition: boolean;
}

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

  getRecipes(page = 1, pageSize = 12, tags: string[] = []): Observable<PaginatedResponse<Recipe>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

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
    allergens: Array.isArray(api?.['allergens']) ? api['allergens'] : [],
    ingredients: (Array.isArray(api?.['ingredients']) ? api['ingredients'] : []).map((ingredient: ApiRecord) => ({
      group: ingredient?.['group'] ?? null,
      name: ingredient?.['name'] ?? '',
      quantity: toNumber(ingredient?.['quantity']),
      unit: ingredient?.['unit'] ?? '',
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
    hasNutrition: calories > 0 || proteinG > 0 || carbsG > 0 || fatG > 0
  };
}

function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
