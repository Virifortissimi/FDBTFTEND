import { MealPlanDto, MealPlanService } from './meal-plan.service';

describe('MealPlanService structured mapping', () => {
    const mealId = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
    const plan: MealPlanDto = {
        id: '1', name: 'Week', planData: '{}', weekStart: '2026-12-21T00:00:00Z', isActive: true,
        structuredDays: [{
            day: 'Monday', date: '2026-12-21T00:00:00Z', totals: { calories: 500, proteinG: 20, carbsG: 50, fatG: 10 },
            meals: [{
                id: mealId, mealType: 'dinner', recipeId: null, recipeSlug: null, recipeName: 'Egusi Soup', recipeImageUrl: null,
                calories: 500, proteinG: 20, carbsG: 50, fatG: 10, servings: 2, prepTimeMinutes: 45, status: 'planned',
                ingredientsSource: 'ai', ingredients: [{ ingredientKey: 'egusi', displayName: 'Egusi', quantityValue: 200, unit: 'g', dimension: 'mass', approx: false, isStaple: false, fromPantry: false }]
            }]
        }]
    };

    it('maps structured days for the planner', () => {
        const days = MealPlanService.toDayPlans(plan)!;
        expect(days[0].name).toBe('Mon');
        expect(days[0].meals[0].title).toBe('Egusi Soup');
        expect(days[0].meals[0].type).toBe('Dinner');
        expect(days[0].meals[0].time).toBe(45);
    });

    it('returns null for plans without structured days', () => {
        expect(MealPlanService.toDayPlans({ ...plan, structuredDays: [] })).toBeNull();
    });

    it('keeps server meal ids and omits ingredients so the server keeps the snapshot', () => {
        const input = MealPlanService.toDayInputs(MealPlanService.toDayPlans(plan)!);
        expect(input[0].date).toBe('2026-12-21');
        expect(input[0].meals[0].id).toBe(mealId);
        expect(input[0].meals[0].mealType).toBe('dinner');
        expect(input[0].meals[0].ingredients).toBeNull();
    });

    it('sends client-only meals without an id', () => {
        const input = MealPlanService.toDayInputs([{ name: 'Tue', meals: [{ id: '4-1-abc', title: 'Oats', type: 'Breakfast', calories: 300, time: 5 }] }]);
        expect(input[0].meals[0].id).toBeNull();
        expect(input[0].meals[0].ingredients).toEqual([]);
    });

    it('formats ingredient amounts', () => {
        expect(MealPlanService.formatIngredient({ ingredientKey: 'rice', displayName: 'Rice', quantityValue: 1.5, unit: 'cup', dimension: 'volume', approx: false, isStaple: true, fromPantry: false })).toBe('1.5 cup Rice');
        expect(MealPlanService.formatIngredient({ ingredientKey: 'salt', displayName: 'Salt', quantityValue: null, unit: null, dimension: null, approx: true, isStaple: true, fromPantry: false })).toBe('Salt');
    });
});
