/**
 * Daily calorie and macro targets from a person's details.
 * The same rules as the API's NutritionTargetCalculator and the mobile onboarding:
 * Mifflin-St Jeor for resting energy, an activity multiplier, then a goal adjustment.
 * Keep the three in step when any of them changes.
 */
export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very_active';
export type Goal = 'lose' | 'maintain' | 'gain';

export interface NutritionTargetInput {
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
}

export interface NutritionTargets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  bmr: number;
  tdee: number;
}

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very_active: 1.725
};

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'Mostly sitting',
  light: 'Lightly active',
  moderate: 'Moderately active',
  very_active: 'Very active'
};

export const GOAL_LABELS: Record<Goal, string> = {
  lose: 'Lose weight',
  maintain: 'Maintain weight',
  gain: 'Gain weight'
};

/** Rounds halves away from zero, as the API does. */
const round = (value: number) => Math.sign(value) * Math.round(Math.abs(value));

/** Returns null when a value is missing or outside the supported range. */
export function calculateNutritionTargets(input: NutritionTargetInput): NutritionTargets | null {
  const { sex, ageYears, heightCm, weightKg, activityLevel, goal } = input;
  const valid = ageYears >= 13 && ageYears <= 100
    && heightCm >= 100 && heightCm <= 250
    && weightKg >= 30 && weightKg <= 300;
  if (!valid) {
    return null;
  }

  const bmr = round(10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === 'male' ? 5 : -161));
  const tdee = round(bmr * ACTIVITY_MULTIPLIERS[activityLevel]);
  const adjusted = goal === 'lose' ? tdee - 450 : goal === 'gain' ? tdee + 300 : tdee;
  const calories = Math.min(4200, Math.max(1200, round(adjusted / 10) * 10));

  const proteinG = round(Math.max(weightKg * (goal === 'maintain' ? 1.8 : 2.0), (calories * 0.24) / 4));
  const fatG = round(Math.max(weightKg * 0.8, (calories * (goal === 'lose' ? 0.25 : 0.27)) / 9));
  const carbsG = Math.max(0, round((calories - proteinG * 4 - fatG * 9) / 4));

  return { calories, proteinG, carbsG, fatG, bmr, tdee };
}
