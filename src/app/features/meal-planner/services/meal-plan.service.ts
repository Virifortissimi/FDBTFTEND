import { Injectable } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { ClientCacheService } from '../../../core/services/client-cache.service';
import { ApiClient } from '../../../core/api/api-client';
import { mealPlansAcceptPlan } from '../../../core/api/generated/fn/meal-plans/meal-plans-accept-plan';
import { mealPlansCookMeal } from '../../../core/api/generated/fn/meal-plans/meal-plans-cook-meal';
import { mealPlansGeneratePlan } from '../../../core/api/generated/fn/meal-plans/meal-plans-generate-plan';
import { mealPlansGetCurrentPlan } from '../../../core/api/generated/fn/meal-plans/meal-plans-get-current-plan';
import { mealPlansGetShoppingPreview } from '../../../core/api/generated/fn/meal-plans/meal-plans-get-shopping-preview';
import { mealPlansRegeneratePart } from '../../../core/api/generated/fn/meal-plans/meal-plans-regenerate-part';
import { mealPlansSkipMeal } from '../../../core/api/generated/fn/meal-plans/meal-plans-skip-meal';
import { mealPlansUndoCookMeal } from '../../../core/api/generated/fn/meal-plans/meal-plans-undo-cook-meal';
import { mealPlansUnskipMeal } from '../../../core/api/generated/fn/meal-plans/meal-plans-unskip-meal';
import { mealPlansUpdatePlan } from '../../../core/api/generated/fn/meal-plans/meal-plans-update-plan';
import { unwrap } from '../../../core/api/unwrap';
import { ShoppingListService } from '../../../core/services/shopping-list.service';
import type { AcceptMealPlanResultDto } from '../../../core/api/generated/models/accept-meal-plan-result-dto';
import type { CookMealResultDto } from '../../../core/api/generated/models/cook-meal-result-dto';
import type { PlannedMealStateDto } from '../../../core/api/generated/models/planned-meal-state-dto';
import type { ShoppingPreviewDto } from '../../../core/api/generated/models/shopping-preview-dto';
import type { UndoCookResultDto } from '../../../core/api/generated/models/undo-cook-result-dto';

export type { AcceptMealPlanResultDto, CookMealResultDto, PlannedMealStateDto, ShoppingPreviewDto, UndoCookResultDto };
export type { PantryChangeDto } from '../../../core/api/generated/models/pantry-change-dto';
export type { ShoppingPreviewLineDto } from '../../../core/api/generated/models/shopping-preview-line-dto';

/** An ingredient snapshot on a planned meal (normalised by the server). */
export interface PlannedIngredient {
    ingredientKey: string;
    displayName: string;
    quantityValue: number | null;
    unit: string | null;
    dimension: string | null;
    approx: boolean;
    isStaple: boolean;
    fromPantry: boolean;
}

/** A planned meal as the planner UI works with it. `id` is the server's stable meal id. */
export interface Meal {
    id: string;
    title: string;
    type: string;
    calories: number;
    time: number;
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
    servings?: number;
    recipeId?: string | null;
    recipeSlug?: string | null;
    recipeImageUrl?: string | null;
    status?: string;
    ingredientsSource?: string;
    ingredients?: PlannedIngredient[];
    /** Set after "Cooked it". */
    servingsEaten?: number | null;
}

export interface DayPlan {
    name: string;
    day?: string;
    date?: string;
    meals: Meal[];
}

export interface StructuredMealDto {
    id: string;
    mealType: string;
    recipeId: string | null;
    recipeSlug: string | null;
    recipeName: string;
    recipeImageUrl: string | null;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    servings: number;
    prepTimeMinutes: number | null;
    status: string;
    ingredientsSource: string;
    ingredients: PlannedIngredient[];
}

export interface StructuredDayDto {
    day: string;
    date: string;
    meals: StructuredMealDto[];
    totals: { calories: number; proteinG: number; carbsG: number; fatG: number };
}

export interface MealPlanDto {
    id: string;
    name: string;
    planData: string;
    weekStart: string;
    isActive: boolean;
    status?: string;
    generatedBy?: string;
    structuredDays?: StructuredDayDto[];
    weekTotals?: { avgCalories: number; avgProteinG: number };
}

/** Body shape for the structured update path (POST MealPlans/update with `days`). */
export interface MealPlanDayInput {
    day?: string | null;
    date?: string | null;
    meals: Array<{
        id?: string | null;
        mealType: string;
        recipeId?: string | null;
        recipeSlug?: string | null;
        recipeName: string;
        recipeImageUrl?: string | null;
        calories: number;
        proteinG: number;
        carbsG: number;
        fatG: number;
        servings: number;
        prepTimeMinutes?: number | null;
        status?: string | null;
        /** Omit to keep the server's ingredient snapshot for an existing meal. */
        ingredients?: Array<{ name: string; quantity?: number | null; unit?: string | null }> | null;
    }>;
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

@Injectable({
    providedIn: 'root'
})
export class MealPlanService {
    private readonly currentCacheKey = 'meal-plan.current';
    private readonly currentCacheTtlMs = 30 * 60 * 1000;

    constructor(
        private api: ApiClient,
        private cache: ClientCacheService,
        private shoppingList: ShoppingListService
    ) { }

    getCurrentPlan() {
        return this.api.call(mealPlansGetCurrentPlan).pipe(
            tap(res => {
                if (res.success) {
                    this.cache.set(this.currentCacheKey, res, this.currentCacheTtlMs);
                }
            })
        );
    }

    /** Legacy free-form update. Prefer {@link updateDays}. */
    updatePlan(name: string, planData: string, weekStart: string) {
        return this.api.call(mealPlansUpdatePlan, { body: { name, planData, weekStart } }).pipe(
            tap(res => {
                if (res.success) this.applyMutationResult(res);
            })
        );
    }

    /** Structured update: meal ids and ingredient snapshots are kept by the server. */
    updateDays(name: string, weekStart: string, days: MealPlanDayInput[]) {
        return this.api.call(mealPlansUpdatePlan, { body: { name, weekStart: MealPlanService.dateOnly(weekStart), days } }).pipe(
            tap(res => {
                if (res.success) this.applyMutationResult(res);
            })
        );
    }

    generatePlan(request: { dietaryType: string; allergies: string[]; calorieTarget: number; days?: number; usePantry?: boolean }) {
        return this.api.call(mealPlansGeneratePlan, { body: request }).pipe(
            tap(res => {
                if (res.success) this.applyMutationResult(res);
            })
        );
    }

    /** Regenerates one day (or one meal) in place. Uses the daily regeneration allowance, not a generation credit. */
    regeneratePart(dayIndex: number, mealIndex?: number | null) {
        return this.api.call(mealPlansRegeneratePart, { body: { dayIndex, mealIndex: mealIndex ?? null } }).pipe(
            tap(res => {
                if (res.success) this.applyMutationResult(res);
            })
        );
    }

    /** Dry run of accepting the plan: what would be added, increased or covered by the pantry. No AI call. */
    getShoppingPreview(planId: string, usePantry: boolean): Observable<ShoppingPreviewDto> {
        return this.api.call(mealPlansGetShoppingPreview, { id: planId, usePantry }).pipe(unwrap<ShoppingPreviewDto>());
    }

    /** Accepts the plan and fills (or merges into) the active shopping list. Safe to repeat. */
    acceptPlan(planId: string, options: { usePantry: boolean; mergeMode: 'merge' | 'replace' }): Observable<AcceptMealPlanResultDto> {
        return this.api.call(mealPlansAcceptPlan, { id: planId, body: options }).pipe(
            unwrap<AcceptMealPlanResultDto>(),
            tap(result => {
                this.cache.remove(this.currentCacheKey);
                this.shoppingList.applyServerList(result.shoppingList);
            })
        );
    }

    /** Logs a planned meal to nutrition ("Cooked it"). Calling it again with other servings updates the log. */
    cookMeal(planId: string, mealId: string, servings: number): Observable<CookMealResultDto> {
        return this.api.call(mealPlansCookMeal, { planId, mealId, body: { servings } }).pipe(
            unwrap<CookMealResultDto>(),
            tap(() => this.invalidateAfterLog())
        );
    }

    /** Undoes "Cooked it": deletes the log and puts used pantry items back. */
    undoCook(planId: string, mealId: string): Observable<UndoCookResultDto> {
        return this.api.call(mealPlansUndoCookMeal, { planId, mealId }).pipe(
            unwrap<UndoCookResultDto>(),
            tap(() => this.invalidateAfterLog())
        );
    }

    skipMeal(planId: string, mealId: string): Observable<PlannedMealStateDto> {
        return this.api.call(mealPlansSkipMeal, { planId, mealId }).pipe(
            unwrap<PlannedMealStateDto>(),
            tap(() => this.cache.remove(this.currentCacheKey))
        );
    }

    unskipMeal(planId: string, mealId: string): Observable<PlannedMealStateDto> {
        return this.api.call(mealPlansUnskipMeal, { planId, mealId }).pipe(
            unwrap<PlannedMealStateDto>(),
            tap(() => this.cache.remove(this.currentCacheKey))
        );
    }

    getCachedCurrentPlan(): any | null {
        return this.cache.get<any>(this.currentCacheKey)?.data ?? null;
    }

    /** Maps the server's structured days to planner days; null when the plan has none (older plans). */
    static toDayPlans(plan: MealPlanDto | null | undefined): DayPlan[] | null {
        const days = plan?.structuredDays;
        if (!Array.isArray(days) || days.length === 0) {
            return null;
        }

        return days.map((day, index) => ({
            name: (day.day || DAY_SHORT[index % 7]).substring(0, 3),
            day: day.day,
            date: day.date,
            meals: (day.meals ?? []).map(meal => ({
                id: meal.id,
                title: meal.recipeName,
                type: MealPlanService.capitalize(meal.mealType),
                calories: meal.calories,
                time: meal.prepTimeMinutes ?? 0,
                proteinG: meal.proteinG,
                carbsG: meal.carbsG,
                fatG: meal.fatG,
                servings: meal.servings,
                recipeId: meal.recipeId,
                recipeSlug: meal.recipeSlug,
                recipeImageUrl: meal.recipeImageUrl,
                status: meal.status,
                ingredientsSource: meal.ingredientsSource,
                ingredients: meal.ingredients ?? []
            }))
        }));
    }

    /**
     * Planner days back to the structured update body. Ingredients are omitted so the server keeps each
     * meal's snapshot (matched by id), which also survives drag-and-drop between days.
     */
    static toDayInputs(days: DayPlan[]): MealPlanDayInput[] {
        return days.map(day => ({
            day: day.day ?? null,
            date: day.date ? MealPlanService.dateOnly(day.date) : null,
            meals: day.meals.map(meal => ({
                id: MealPlanService.isGuid(meal.id) ? meal.id : null,
                mealType: (meal.type || 'meal').toLowerCase(),
                recipeId: meal.recipeId ?? null,
                recipeSlug: meal.recipeSlug ?? null,
                recipeName: meal.title || 'Meal',
                recipeImageUrl: meal.recipeImageUrl ?? null,
                calories: Math.max(0, Math.round(Number(meal.calories) || 0)),
                proteinG: Math.max(0, Number(meal.proteinG) || 0),
                carbsG: Math.max(0, Number(meal.carbsG) || 0),
                fatG: Math.max(0, Number(meal.fatG) || 0),
                servings: Number(meal.servings) > 0 ? Number(meal.servings) : 1,
                prepTimeMinutes: Number(meal.time) > 0 ? Math.round(Number(meal.time)) : null,
                status: meal.status ?? null,
                ingredients: MealPlanService.isGuid(meal.id) ? null : []
            }))
        }));
    }

    static formatIngredient(ingredient: PlannedIngredient): string {
        if (ingredient.quantityValue == null) {
            return ingredient.displayName;
        }

        const amount = Number.isInteger(ingredient.quantityValue)
            ? String(ingredient.quantityValue)
            : String(Math.round(ingredient.quantityValue * 100) / 100);
        return !ingredient.unit || ingredient.unit === 'piece'
            ? `${amount} ${ingredient.displayName}`
            : `${amount} ${ingredient.unit} ${ingredient.displayName}`;
    }

    static dateOnly(value: string): string {
        return String(value).split('T')[0];
    }

    private static isGuid(value: string | null | undefined): boolean {
        return !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    }

    private static capitalize(value: string): string {
        const normalized = String(value || 'Meal').trim();
        return normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : 'Meal';
    }

    /** Number of planned ingredients the server matched to the user's pantry. */
    static pantryIngredientCount(days: DayPlan[]): number {
        return days.reduce((total, day) => total + day.meals.reduce(
            (sum, meal) => sum + (meal.ingredients ?? []).filter(ingredient => ingredient.fromPantry).length, 0), 0);
    }

    static isServerMealId(value: string | null | undefined): boolean {
        return MealPlanService.isGuid(value);
    }

    private invalidateAfterLog(): void {
        this.cache.remove(this.currentCacheKey);
        this.cache.remove('nutrition.today');
        this.cache.remove('dashboard.analytics');
        this.cache.remove('pantry.list');
    }

    private applyMutationResult(res: any): void {
        this.cache.set(this.currentCacheKey, res, this.currentCacheTtlMs);
        this.cache.remove('dashboard.analytics');
        this.cache.remove('shopping.latest');
    }
}
