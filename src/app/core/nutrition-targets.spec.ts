import { calculateNutritionTargets } from './nutrition-targets';

describe('calculateNutritionTargets', () => {
  it('matches the API for a man losing weight', () => {
    // The same case as the API's NutritionTargetCalculatorTests.
    expect(calculateNutritionTargets({
      sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activityLevel: 'moderate', goal: 'lose'
    })).toEqual({ bmr: 1780, tdee: 2759, calories: 2310, proteinG: 160, fatG: 64, carbsG: 274 });
  });

  it('matches the API for a woman maintaining weight', () => {
    const targets = calculateNutritionTargets({
      sex: 'female', ageYears: 28, heightCm: 165, weightKg: 60, activityLevel: 'light', goal: 'maintain'
    });

    expect(targets?.bmr).toBe(1330);
    expect(targets?.tdee).toBe(1829);
    expect(targets?.calories).toBe(1830);
    expect(targets?.proteinG).toBe(110);
  });

  it('never recommends fewer than 1200 calories', () => {
    expect(calculateNutritionTargets({
      sex: 'female', ageYears: 70, heightCm: 150, weightKg: 40, activityLevel: 'sedentary', goal: 'lose'
    })?.calories).toBe(1200);
  });

  it('returns nothing for values outside the supported range', () => {
    const base = { sex: 'male', activityLevel: 'moderate', goal: 'lose' } as const;

    expect(calculateNutritionTargets({ ...base, ageYears: 5, heightCm: 170, weightKg: 70 })).toBeNull();
    expect(calculateNutritionTargets({ ...base, ageYears: 30, heightCm: 40, weightKg: 70 })).toBeNull();
    expect(calculateNutritionTargets({ ...base, ageYears: 30, heightCm: 170, weightKg: 500 })).toBeNull();
    expect(calculateNutritionTargets({ ...base, ageYears: NaN, heightCm: 170, weightKg: 70 })).toBeNull();
  });
});
