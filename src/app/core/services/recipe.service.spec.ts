import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RecipeService, formatIngredientAmount, formatQuantity, normalizeRecipe } from './recipe.service';
import { environment } from '../../../environments/environment';

describe('normalizeRecipe', () => {
  it('flattens the nested nutrition and maps the API time fields', () => {
    const recipe = normalizeRecipe({
      id: 'abc',
      name: 'Jollof Rice',
      slug: 'jollof-rice',
      prepTimeMin: 15,
      cookTimeMin: 45,
      servings: 4,
      nutrition: { calories: 520, proteinG: 18, carbsG: 80, fatG: 12 }
    });

    expect(recipe.calories).toBe(520);
    expect(recipe.proteinG).toBe(18);
    expect(recipe.prepTimeMinutes).toBe(15);
    expect(recipe.cookTimeMinutes).toBe(45);
    expect(recipe.hasNutrition).toBeTrue();
  });

  it('marks recipes with all-zero nutrition as having no nutrition data', () => {
    const recipe = normalizeRecipe({
      id: 'abc',
      name: 'Carrot cupcake',
      nutrition: { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }
    });

    expect(recipe.hasNutrition).toBeFalse();
  });

  it('tolerates missing fields without producing undefined or NaN', () => {
    const recipe = normalizeRecipe({ name: 'Mystery dish' });

    expect(recipe.calories).toBe(0);
    expect(recipe.prepTimeMinutes).toBe(0);
    expect(recipe.dietaryTags).toEqual([]);
    expect(recipe.ingredients).toEqual([]);
    expect(recipe.steps).toEqual([]);
    expect(recipe.imageUrl).toBeUndefined();
  });

  it('orders steps and drops empty ones', () => {
    const recipe = normalizeRecipe({
      steps: [
        { order: 2, instruction: 'Fry the onions', tips: { chefTip: 'Low heat' } },
        { order: 3, instruction: '   ' },
        { order: 1, instruction: 'Wash the rice' }
      ]
    });

    expect(recipe.steps.map(step => step.instruction)).toEqual(['Wash the rice', 'Fry the onions']);
    expect(recipe.steps[1].chefTip).toBe('Low heat');
  });
});

describe('meal types', () => {
  it('keeps the known meal-type labels and drops the rest', () => {
    const recipe = normalizeRecipe({ name: 'Akara', mealTypes: ['breakfast', 'brunch', 7, 'snack'] });

    expect(recipe.mealTypes).toEqual(['breakfast', 'snack']);
    expect(normalizeRecipe({ name: 'Old recipe' }).mealTypes).toEqual([]);
  });

  it('sends the meal type filter only when one is chosen', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(RecipeService);
    const http = TestBed.inject(HttpTestingController);
    const base = `${environment.apiUrl}/recipes`;

    service.getRecipes(1, 12, [], 'breakfast').subscribe();
    const filtered = http.expectOne(request => request.url === base);
    expect(filtered.request.params.get('mealType')).toBe('breakfast');
    filtered.flush({ success: true, data: [], meta: { page: 1, pageSize: 12, total: 0 } });

    service.getRecipes(1, 12).subscribe();
    const all = http.expectOne(request => request.url === base);
    expect(all.request.params.has('mealType')).toBeFalse();
    all.flush({ success: true, data: [], meta: { page: 1, pageSize: 12, total: 0 } });
    http.verify();
  });
});

describe('RecipeService favourites', () => {
  let service: RecipeService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/recipes`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(RecipeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads saved recipe ids and reports whether a recipe is saved', () => {
    service.loadFavoriteIds().subscribe();
    http.expectOne(`${base}/favorites/ids`).flush({ success: true, data: ['a', 'b'], meta: { count: 2, limit: 10, unlimited: false } });

    expect(service.isFavorite('a')).toBeTrue();
    expect(service.isFavorite('z')).toBeFalse();
    expect(service.favoritesMeta()?.limit).toBe(10);
  });

  it('adds and removes a saved recipe', () => {
    service.addFavorite('a').subscribe();
    const add = http.expectOne(`${base}/a/favorite`);
    expect(add.request.method).toBe('PUT');
    add.flush({ success: true, meta: { count: 1, limit: 10, unlimited: false } });
    expect(service.isFavorite('a')).toBeTrue();

    service.removeFavorite('a').subscribe();
    const remove = http.expectOne(`${base}/a/favorite`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ success: true, meta: { count: 0, limit: 10, unlimited: false } });
    expect(service.isFavorite('a')).toBeFalse();
  });

  it('does not mark a recipe as saved when the server rejects it', () => {
    service.addFavorite('a').subscribe({ error: () => undefined });
    http.expectOne(`${base}/a/favorite`).flush({ success: false, errors: ['Limit reached'] }, { status: 403, statusText: 'Forbidden' });

    expect(service.isFavorite('a')).toBeFalse();
  });
});

describe('formatIngredientAmount', () => {
  it('writes halves and quarters as fractions', () => {
    expect(formatQuantity(0.5)).toBe('½');
    expect(formatQuantity(1.5)).toBe('1½');
    expect(formatQuantity(0.25)).toBe('¼');
    expect(formatQuantity(2)).toBe('2');
    expect(formatQuantity(1.8)).toBe('1.8');
  });

  it('shows the amount with its unit, and nothing when it is not known', () => {
    expect(formatIngredientAmount({ quantity: 2, unit: 'cups', quantityEstimated: false })).toBe('2 cups');
    expect(formatIngredientAmount({ quantity: 3, unit: '', quantityEstimated: false })).toBe('3');
    expect(formatIngredientAmount({ quantity: 0, unit: 'cups', quantityEstimated: false })).toBe('');
  });

  it('says "about" for an estimated amount', () => {
    expect(formatIngredientAmount({ quantity: 3, unit: 'tbsp', quantityEstimated: true })).toBe('about 3 tbsp');
  });
});
