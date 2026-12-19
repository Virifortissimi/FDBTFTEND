import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../../../core/api/generated/api-configuration';
import { ShoppingListService } from '../../../core/services/shopping-list.service';
import { cacheStubProvider } from '../../../../testing/cache-stub';
import { MealPlanService } from './meal-plan.service';

describe('MealPlanService plan → shop → log', () => {
    let http: HttpTestingController;
    let service: MealPlanService;
    const root = 'https://api.test/api/v1/MealPlans';
    const planId = '11111111-1111-1111-1111-111111111111';
    const mealId = '22222222-2222-2222-2222-222222222222';
    const mealState = { id: mealId, mealPlanId: planId, mealType: 'dinner', recipeName: 'Egusi', status: 'cooked', cookedAt: null, skippedAt: null, servingsEaten: 1.5, loggedHealthLogId: 'log1' };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider()]
        });
        http = TestBed.inject(HttpTestingController);
        service = TestBed.inject(MealPlanService);
    });

    afterEach(() => http.verify());

    it('asks for a shopping preview with the pantry flag', () => {
        let lines = -1;
        service.getShoppingPreview(planId, false).subscribe(p => (lines = p.toAdd.length));
        const req = http.expectOne(r => r.url === `${root}/${planId}/shopping-preview`);
        expect(req.request.params.get('usePantry')).toBe('false');
        req.flush({ success: true, data: { mealPlanId: planId, usedPantry: false, toAdd: [{}], toIncrease: [], coveredByPantry: [], checkYouHave: [], unparsed: [] } });
        expect(lines).toBe(1);
    });

    it('accepts a plan and shows the returned shopping list', () => {
        service.acceptPlan(planId, { usePantry: true, mergeMode: 'merge' }).subscribe();
        const req = http.expectOne(`${root}/${planId}/accept`);
        expect(req.request.body).toEqual({ usePantry: true, mergeMode: 'merge' });
        req.flush({
            success: true,
            data: {
                plan: { id: planId, status: 'accepted', acceptedAt: null, shoppingListId: 'l1', pantryAware: false },
                shoppingList: { id: 'l1', generatedAt: '', items: [{ id: 'i1', name: 'Onion', quantity: '3', category: 'Produce', isChecked: false, sources: [{ mealName: 'Egusi' }] }] },
                diff: { toAdd: [], toIncrease: [], coveredByPantry: [], checkYouHave: [], unparsed: [] }
            }
        });

        const list = TestBed.inject(ShoppingListService).currentList();
        expect(list?.items[0].name).toBe('Onion');
        expect(list?.items[0].forMeals).toEqual(['Egusi']);
    });

    it('cooks a meal with the servings eaten and undoes it with DELETE', () => {
        let status = '';
        service.cookMeal(planId, mealId, 1.5).subscribe(r => (status = r.meal.status));
        const cook = http.expectOne(`${root}/${planId}/meals/${mealId}/cook`);
        expect(cook.request.method).toBe('POST');
        expect(cook.request.body).toEqual({ servings: 1.5 });
        cook.flush({ success: true, data: { log: { calories: 600 }, meal: mealState, pantryChanges: [] } });
        expect(status).toBe('cooked');

        service.undoCook(planId, mealId).subscribe(r => (status = r.meal.status));
        const undo = http.expectOne(`${root}/${planId}/meals/${mealId}/cook`);
        expect(undo.request.method).toBe('DELETE');
        undo.flush({ success: true, data: { meal: { ...mealState, status: 'planned' }, deletedLogId: 'log1', pantryChanges: [] } });
        expect(status).toBe('planned');
    });

    it('skips and un-skips a meal', () => {
        service.skipMeal(planId, mealId).subscribe();
        const skip = http.expectOne(`${root}/${planId}/meals/${mealId}/skip`);
        expect(skip.request.method).toBe('POST');
        skip.flush({ success: true, data: { ...mealState, status: 'skipped' } });

        service.unskipMeal(planId, mealId).subscribe();
        const unskip = http.expectOne(`${root}/${planId}/meals/${mealId}/skip`);
        expect(unskip.request.method).toBe('DELETE');
        unskip.flush({ success: true, data: { ...mealState, status: 'planned' } });
    });

    it('counts ingredients matched to the pantry', () => {
        const ingredient = { ingredientKey: 'rice', displayName: 'Rice', quantityValue: 1, unit: 'kg', dimension: 'mass', approx: false, isStaple: false, fromPantry: true };
        expect(MealPlanService.pantryIngredientCount([
            { name: 'Mon', meals: [{ id: '1', title: 'A', type: 'Lunch', calories: 1, time: 1, ingredients: [ingredient, { ...ingredient, fromPantry: false }] }] }
        ])).toBe(1);
    });
});
