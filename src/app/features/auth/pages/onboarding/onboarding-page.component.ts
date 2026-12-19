import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { UserService } from '../../../../core/services/user.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { firstValueFrom } from 'rxjs';

type GoalIntent = 'lose' | 'maintain' | 'gain';
type GoalField = 'calories' | 'protein' | 'carbs' | 'fat';
type Sex = 'male' | 'female';
type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very_active';

type GoalPreset = {
  label: string;
  summary: string;
};

type Recommendation = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  bmr: number;
  tdee: number;
};

@Component({
    selector: 'app-onboarding',
    imports: [CommonModule, FormsModule],
    template: `
    <div style="min-height: 100vh; background: var(--surface-base); display: flex; align-items: center; justify-content: center; padding: calc(var(--public-chrome-height) + 2rem) 1.5rem 3rem; background: var(--surface-subtle);">

      <div class="card" style="width: 100%; max-width: 680px; padding: 2.5rem;">
        <div style="margin-bottom: 2.5rem;">
          <div style="height: 4px; background: var(--surface-subtle); border-radius: var(--radius); overflow: hidden; display: flex;">
            <div [style.width.%]="(visibleStep() / 4) * 100" style="height: 100%; background: var(--accent); transition: width 0.3s ease;"></div>
          </div>
          <div class="progress-labels">
            <span class="type-body-s" [class.progress-label--done]="visibleStep() >= 1">Goal</span>
            <span class="type-body-s" [class.progress-label--done]="visibleStep() >= 2">Profile</span>
            <span class="type-body-s" [class.progress-label--done]="visibleStep() >= 3">Calories</span>
            <span class="type-body-s" [class.progress-label--done]="visibleStep() >= 4">Preferences</span>
          </div>
        </div>

        <div *ngIf="currentStep() === 1">
          <header style="margin-bottom: 2rem;">
            <h1 class="type-display" style="margin-bottom: 0.5rem;">Choose your goal</h1>
            <p class="type-body" style="color: var(--ink-secondary);">
              Pick the outcome you want most. FoodBot will use it to personalize your calorie target.
            </p>
          </header>

          <div class="goal-grid">
            <button
              *ngFor="let goal of goalOptions"
              type="button"
              class="goal-card"
              [class.active]="selectedGoal() === goal.key"
              (click)="selectGoal(goal.key)">
              <strong class="goal-card__title">{{ goal.label }}</strong>
              <span class="goal-card__body">{{ goal.summary }}</span>
            </button>
          </div>

          <div class="flex justify-end mt-8">
            <button (click)="nextStep()" class="btn-green" style="width: 100%;">Next: your details</button>
          </div>
        </div>

        <div *ngIf="currentStep() === 2">
          <header style="margin-bottom: 2rem;">
            <h1 class="type-display" style="margin-bottom: 0.5rem;">Tell us about you</h1>
            <p class="type-body" style="color: var(--ink-secondary);">
              These details help estimate your BMR and TDEE so your calorie target feels personal rather than guessed.
            </p>
          </header>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="form-label" for="ob-sex">Sex</label>
              <select id="ob-sex" [(ngModel)]="personalMetrics.sex" class="form-input">
                <option [ngValue]="null">Select sex</option>
                <option *ngFor="let option of sexOptions" [ngValue]="option.key">{{ option.label }}</option>
              </select>
            </div>
            <div>
              <label class="form-label" for="ob-activity">Activity level</label>
              <select id="ob-activity" [(ngModel)]="personalMetrics.activityLevel" class="form-input">
                <option *ngFor="let option of activityOptions" [ngValue]="option.key">{{ option.label }}</option>
              </select>
            </div>
            <div>
              <label class="form-label" for="ob-age">Age</label>
              <input id="ob-age" [(ngModel)]="personalMetrics.ageYears" type="number" class="form-input" min="16" max="100" placeholder="e.g. 29">
            </div>
            <div>
              <label class="form-label" for="ob-height">Height</label>
              <div class="relative">
                <input id="ob-height" [(ngModel)]="personalMetrics.heightCm" type="number" class="form-input" min="120" max="230" placeholder="e.g. 170" style="padding-right: 3rem;">
                <span class="field-unit">cm</span>
              </div>
            </div>
            <div class="sm:col-span-2">
              <label class="form-label" for="ob-weight">Weight</label>
              <div class="relative">
                <input id="ob-weight" [(ngModel)]="personalMetrics.weightKg" type="number" class="form-input" min="35" max="300" step="0.1" placeholder="e.g. 72.5" style="padding-right: 3rem;">
                <span class="field-unit">kg</span>
              </div>
            </div>
          </div>

          <div class="helper-card" style="margin-top: 1rem;">
            <strong>Why we ask</strong>
            <p>FoodBot uses your age, height, weight, sex, and activity level to estimate your daily energy needs before adjusting for your goal.</p>
          </div>

          <div class="flex gap-4 mt-8">
            <button (click)="prevStep()" class="btn-outline" style="flex: 1;">Back</button>
            <button (click)="nextStep()" class="btn-green" style="flex: 2;" [disabled]="!canCalculateRecommendation()">Next: your target</button>
          </div>
        </div>

        <div *ngIf="currentStep() === 3">
          <header style="margin-bottom: 2rem;">
            <h1 class="type-display" style="margin-bottom: 0.5rem;">Your daily target</h1>
            <p class="type-body" style="color: var(--ink-secondary);">
              How much to eat in a whole day. It sets the targets in your tracker and meal plan. You can change it later in Profile.
            </p>
          </header>

          <section class="recommendation-card" *ngIf="recommendation() as rec">
            <div class="recommendation-card__main">
              <span class="recommendation-card__eyebrow">
                {{ goals.calories === rec.calories ? 'Recommended for ' + (activeGoalPreset().label | lowercase) : 'Your target' }}
              </span>
              <p class="recommendation-card__value">{{ goals.calories | number }} kcal <span>a day</span></p>
              <p class="recommendation-card__body">{{ activeGoalPreset().summary }}</p>
              <button *ngIf="goals.calories !== rec.calories" type="button" class="btn-outline recommendation-card__reset" (click)="resetToRecommendation()">
                Use recommended {{ rec.calories | number }} kcal
              </button>
            </div>
            <dl class="recommendation-card__stats">
              <div>
                <dt>You burn at rest</dt>
                <dd>{{ rec.bmr | number }} kcal</dd>
              </div>
              <div>
                <dt>You burn with your activity</dt>
                <dd>{{ rec.tdee | number }} kcal</dd>
              </div>
            </dl>
          </section>

          <details class="helper-details" style="margin-top: 1rem;">
            <summary>Why this number?</summary>
            <p>
              We estimate what your body burns at rest from your age, height, weight and sex, then add your activity level.
              For weight loss we take a little off that total; for gain we add a little. Eating your target most days moves you
              toward your goal at a steady, safe pace.
            </p>
          </details>

          <div class="space-y-6" style="margin-top: 2rem;">
            <div class="manual-edit-card">
              <div class="flex justify-between items-center mb-2">
                <label class="form-label" style="margin: 0;">Daily calories</label>
                <span style="font-weight: 600; color: var(--ink-primary);">{{ goals.calories }} kcal</span>
              </div>
              <input type="number" class="form-input" [ngModel]="goals.calories" (ngModelChange)="updateGoalField('calories', $event)" min="1200" max="4200" step="10">
              <input type="range" [ngModel]="goals.calories" (ngModelChange)="updateGoalField('calories', $event)" min="1200" max="4200" step="10" class="w-full" style="margin-top: 1rem;">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div class="card-stat" style="padding: 1rem;">
                <label class="form-label" style="font-size: 0.8125rem;">Protein (g)</label>
                <input type="number" class="form-input" style="text-align: center;" [ngModel]="goals.protein" (ngModelChange)="updateGoalField('protein', $event)">
              </div>
              <div class="card-stat" style="padding: 1rem;">
                <label class="form-label" style="font-size: 0.8125rem;">Carbs (g)</label>
                <input type="number" class="form-input" style="text-align: center;" [ngModel]="goals.carbs" (ngModelChange)="updateGoalField('carbs', $event)">
              </div>
              <div class="card-stat" style="padding: 1rem;">
                <label class="form-label" style="font-size: 0.8125rem;">Fat (g)</label>
                <input type="number" class="form-input" style="text-align: center;" [ngModel]="goals.fat" (ngModelChange)="updateGoalField('fat', $event)">
              </div>
            </div>
          </div>

          <div class="flex gap-4 mt-8">
            <button (click)="prevStep()" class="btn-outline" style="flex: 1;">Back</button>
            <button (click)="nextStep()" class="btn-green" style="flex: 2;">Next: preferences</button>
          </div>
        </div>

        <div *ngIf="currentStep() === 4">
          <header style="margin-bottom: 2.5rem;">
            <h1 class="type-display" style="margin-bottom: 0.5rem;">Dietary preferences</h1>
            <p class="type-body" style="color: var(--ink-secondary);">Select up to {{ maxDietaryPreferences }} dietary patterns you follow or prefer.</p>
          </header>

          <div class="flex flex-wrap gap-2">
            <button *ngFor="let pref of dietaryOptions" (click)="togglePref(pref.key)"
                    class="tag-selection"
                    [class.active]="preferences.includes(pref.key)"
                    [class.disabled]="isPreferenceDisabled(pref.key)"
                    [disabled]="isPreferenceDisabled(pref.key)">
              {{ pref.label }}
            </button>
          </div>
          <p class="type-body-s" style="margin-top: 1rem; color: var(--ink-secondary);">
            {{ preferences.length }} / {{ maxDietaryPreferences }} selected
          </p>

          <div class="flex gap-4 mt-8">
            <button (click)="prevStep()" class="btn-outline" style="flex: 1;">Back</button>
            <button (click)="nextStep()" class="btn-green" style="flex: 2;" [disabled]="loading()">
              {{ loading() ? 'Saving...' : 'Finish Setup' }}
            </button>
          </div>
        </div>

        <div *ngIf="currentStep() === 5" style="text-align: center;">
          <div class="onboarding-complete-icon" role="img" aria-label="FoodBot setup complete">
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
          </div>
          <h1 class="type-display" style="margin-bottom: 0.75rem;">You're all set</h1>
          <p class="type-body" style="color: var(--ink-secondary); margin-bottom: 3rem;">
            Your goal, profile details, calorie target, and food preferences are saved.
          </p>

          <button (click)="finish()" class="btn-green" style="width: 100%;">Go to dashboard</button>
        </div>
      </div>
    </div>
  `,
    styles: [`
    .progress-labels {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      margin-top: 0.75rem;
      flex-wrap: wrap;
    }
    .progress-label--done { color: var(--accent); font-weight: 600; }
    .onboarding-complete-icon {
      width: 4rem;
      height: 4rem;
      margin: 0 auto 1.5rem;
      border-radius: var(--radius);
      background: var(--green-50);
      color: var(--green-700);
      border: 1px solid var(--green-100);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.4rem;
      font-weight: 700;
    }
    .goal-grid {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    }
    .goal-card {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      text-align: left;
      padding: 1.25rem;
      border-radius: var(--radius);
      border: 1px solid var(--border-default);
      background: var(--surface-base);
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .goal-card:hover {
      border-color: var(--border-strong);
    }
    .goal-card.active {
      border-color: var(--accent);
      background: var(--accent-tint);
    }
    .goal-card__eyebrow,
    .recommendation-card__eyebrow {
      font-size: 0.75rem;
      color: var(--ink-secondary);
    }
    .goal-card__title {
      font-size: 1.125rem;
      color: var(--ink-primary);
    }
    .goal-card__body,
    .recommendation-card__body,
    .recommendation-card__stats p,
    .helper-card p,
    .helper-details p {
      color: var(--ink-secondary);
      margin: 0;
    }
    .recommendation-card {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1.5rem;
      padding: 1.5rem;
      border-radius: var(--radius);
      background: var(--accent-tint);
      border: 1px solid var(--green-100);
    }
    .recommendation-card__main { flex: 1 1 18rem; min-width: 0; }
    .recommendation-card__reset { margin-top: 1rem; }
    .recommendation-card__stats {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      flex: 0 1 13rem;
    }
    .recommendation-card__stats dt { font-size: 0.8125rem; color: var(--ink-secondary); }
    .recommendation-card__stats dd { margin: 0; font-weight: 600; color: var(--ink-primary); }
    .recommendation-card__value {
      font-size: 2rem;
      line-height: 1;
      margin: 0.5rem 0;
      color: var(--accent);
      font-weight: 600;
    }
    .recommendation-card__value span { font-size: 1rem; font-weight: 400; color: var(--ink-secondary); }
    .helper-grid {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    }
    .helper-card,
    .manual-edit-card,
    .helper-details {
      padding: 1rem 1.25rem;
      border-radius: var(--radius);
      border: 1px solid var(--border-default);
      background: var(--surface-base);
    }
    .helper-details summary {
      cursor: pointer;
      font-weight: 600;
      color: var(--ink-primary);
    }
    .field-unit {
      position: absolute;
      right: 0.75rem;
      top: 50%;
      transform: translateY(-50%);
      color: var(--ink-placeholder);
      font-size: 0.75rem;
    }
    .tag-selection {
      padding: 0.5rem 0.875rem;
      border-radius: var(--radius);
      border: 1px solid var(--border-default);
      background: var(--surface-base);
      color: var(--ink-secondary);
      font-weight: 600;
      font-size: 0.9375rem;
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
    }
    .tag-selection:hover {
      border-color: var(--border-strong);
    }
    .tag-selection.active {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--on-accent);
    }
    .tag-selection.disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    input[type='range'] {
      height: 4px;
      -webkit-appearance: none;
      background: var(--border-subtle);
      border-radius: var(--radius);
    }
    input[type='range']::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 20px;
      height: 20px;
      background: var(--accent);
      border: 2px solid var(--surface-base);
      border-radius: var(--radius);
      cursor: pointer;
    }
    @media (max-width: 640px) {
      .recommendation-card {
        flex-direction: column;
      }
      .recommendation-card__stats {
        text-align: left;
      }
    }
  `]
})
export class OnboardingPageComponent {
  readonly maxDietaryPreferences = 3;
  readonly goalOptions: { key: GoalIntent; label: string; summary: string }[] = [
    { key: 'lose', label: 'Lose weight', summary: 'Create a small calorie deficit for steady fat loss.' },
    { key: 'maintain', label: 'Maintain weight', summary: 'Stay close to the calories your body likely uses each day.' },
    { key: 'gain', label: 'Gain weight', summary: 'Add extra fuel to support muscle or intentional weight gain.' }
  ];
  readonly goalPresets: Record<GoalIntent, GoalPreset> = {
    lose: { label: 'weight loss', summary: 'A reduced target based on your estimated daily energy needs.' },
    maintain: { label: 'maintenance', summary: 'A balanced target based on your estimated daily energy needs.' },
    gain: { label: 'weight gain', summary: 'An increased target based on your estimated daily energy needs.' }
  };
  readonly sexOptions: { key: Sex; label: string }[] = [
    { key: 'female', label: 'Female' },
    { key: 'male', label: 'Male' }
  ];
  readonly activityOptions: { key: ActivityLevel; label: string }[] = [
    { key: 'sedentary', label: 'Sedentary' },
    { key: 'light', label: 'Lightly active' },
    { key: 'moderate', label: 'Moderately active' },
    { key: 'very_active', label: 'Very active' }
  ];

  private userService = inject(UserService);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private router = inject(Router);

  currentStep = signal(1);
  loading = signal(false);
  selectedGoal = signal<GoalIntent>('maintain');

  personalMetrics: {
    sex: Sex | null;
    ageYears: number | null;
    heightCm: number | null;
    weightKg: number | null;
    activityLevel: ActivityLevel;
  } = {
    sex: null,
    ageYears: null,
    heightCm: null,
    weightKg: null,
    activityLevel: 'moderate'
  };

  goals = {
    calories: 2200,
    protein: 150,
    carbs: 220,
    fat: 70
  };

  private goalFieldTouched: Record<GoalField, boolean> = {
    calories: false,
    protein: false,
    carbs: false,
    fat: false
  };

  preferences: string[] = [];

  dietaryOptions = [
    { key: 'Nigerian', label: 'Nigerian Cuisine' },
    { key: 'Vegetarian', label: 'Vegetarian' },
    { key: 'Vegan', label: 'Vegan' },
    { key: 'Keto', label: 'Keto' },
    { key: 'Halal', label: 'Halal' },
    { key: 'High Protein', label: 'High Protein' },
    { key: 'Weight Loss', label: 'Weight Loss' }
  ];

  visibleStep(): number {
    return Math.min(this.currentStep(), 4);
  }

  activeGoalPreset(): GoalPreset {
    return this.goalPresets[this.selectedGoal()];
  }

  recommendation(): Recommendation | null {
    if (!this.canCalculateRecommendation()) {
      return null;
    }

    const sexAdjustment = this.personalMetrics.sex === 'male' ? 5 : -161;
    const bmrBase = (10 * this.personalMetrics.weightKg!)
      + (6.25 * this.personalMetrics.heightCm!)
      - (5 * this.personalMetrics.ageYears!);
    const bmr = Math.round(bmrBase + sexAdjustment);
    const tdee = Math.round(bmr * this.activityMultiplier(this.personalMetrics.activityLevel));
    const calories = this.clampCalories(this.adjustCaloriesForGoal(tdee, this.selectedGoal()));
    const proteinMultiplier = this.selectedGoal() === 'maintain' ? 1.8 : 2.0;
    const protein = Math.round(Math.max(this.personalMetrics.weightKg! * proteinMultiplier, calories * 0.24 / 4));
    const fatRatio = this.selectedGoal() === 'lose' ? 0.25 : 0.27;
    const fat = Math.round(Math.max(this.personalMetrics.weightKg! * 0.8, calories * fatRatio / 9));
    const carbs = Math.max(0, Math.round((calories - (protein * 4) - (fat * 9)) / 4));

    return { calories, protein, carbs, fat, bmr, tdee };
  }

  canCalculateRecommendation(): boolean {
    return !!this.personalMetrics.sex
      && !!this.personalMetrics.ageYears
      && !!this.personalMetrics.heightCm
      && !!this.personalMetrics.weightKg;
  }

  selectGoal(goal: GoalIntent) {
    this.selectedGoal.set(goal);
    this.applyRecommendation();
  }

  nextStep() {
    if (this.currentStep() === 2) {
      this.applyRecommendation();
    }

    if (this.currentStep() === 4) {
      this.submit();
      return;
    }

    this.currentStep.set(this.currentStep() + 1);
  }

  prevStep() {
    this.currentStep.set(this.currentStep() - 1);
  }

  updateGoalField(field: GoalField, value: number | string) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return;
    }

    this.goalFieldTouched[field] = true;
    const normalized = field === 'calories'
      ? this.clampCalories(parsed)
      : Math.max(0, Math.round(parsed));
    this.goals[field] = normalized;
  }

  resetToRecommendation() {
    this.goalFieldTouched = {
      calories: false,
      protein: false,
      carbs: false,
      fat: false
    };
    this.applyRecommendation(true);
  }

  togglePref(key: string) {
    if (this.preferences.includes(key)) {
      this.preferences = this.preferences.filter(p => p !== key);
    } else if (this.preferences.length < this.maxDietaryPreferences) {
      this.preferences.push(key);
    }
  }

  isPreferenceDisabled(key: string): boolean {
    return !this.preferences.includes(key) && this.preferences.length >= this.maxDietaryPreferences;
  }

  async submit() {
    this.loading.set(true);
    const data = {
      goalIntent: this.selectedGoal(),
      sex: this.personalMetrics.sex,
      ageYears: this.personalMetrics.ageYears,
      heightCm: this.personalMetrics.heightCm,
      weightKg: this.personalMetrics.weightKg,
      activityLevel: this.personalMetrics.activityLevel,
      caloriesGoal: this.goals.calories,
      proteinGoal: this.goals.protein,
      carbsGoal: this.goals.carbs,
      fatGoal: this.goals.fat,
      dietaryPreferences: this.preferences
    };

    try {
      await this.authService.ensureValidToken();
      await firstValueFrom(this.userService.completeOnboarding(data));
      this.applyOnboardingSuccess();
    } catch (err: any) {
      if (err?.status === 401) {
        const token = this.authService.token();
        if (token && this.looksLikeJwt(token)) {
          try {
            await firstValueFrom(this.userService.completeOnboardingWithToken(data, token));
            this.applyOnboardingSuccess();
            return;
          } catch (retryErr: any) {
            this.toastService.error(this.resolveOnboardingError(retryErr));
            return;
          }
        }
      }

      this.toastService.error(this.resolveOnboardingError(err));
    } finally {
      this.loading.set(false);
    }
  }

  private applyRecommendation(forceAll = false) {
    const recommendation = this.recommendation();
    if (!recommendation) {
      return;
    }

    this.setGoalFromRecommendation('calories', recommendation.calories, forceAll);
    this.setGoalFromRecommendation('protein', recommendation.protein, forceAll);
    this.setGoalFromRecommendation('carbs', recommendation.carbs, forceAll);
    this.setGoalFromRecommendation('fat', recommendation.fat, forceAll);
  }

  private setGoalFromRecommendation(field: GoalField, value: number, forceAll: boolean) {
    if (forceAll || !this.goalFieldTouched[field]) {
      this.goals[field] = value;
    }
  }

  private activityMultiplier(level: ActivityLevel): number {
    return {
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      very_active: 1.725
    }[level];
  }

  private adjustCaloriesForGoal(tdee: number, goal: GoalIntent): number {
    if (goal === 'lose') {
      return tdee - 450;
    }

    if (goal === 'gain') {
      return tdee + 300;
    }

    return tdee;
  }

  private clampCalories(value: number): number {
    return Math.max(1200, Math.min(4200, Math.round(value / 10) * 10));
  }

  private applyOnboardingSuccess() {
    this.currentStep.set(5);
    this.toastService.success('Onboarding completed successfully.');
    const currentUser = this.authService.user();
    if (currentUser) {
      currentUser.onboardingCompleted = true;
      this.authService.user.set({ ...currentUser });
    }
  }

  private resolveOnboardingError(err: any): string {
    const message = err?.error?.errors?.[0]
      || err?.error?.message
      || err?.message
      || null;

    if (err?.status === 401) {
      return message || 'Your session could not be verified. Please sign in again.';
    }

    return message || 'Failed to save your preferences. Please try again.';
  }

  private looksLikeJwt(value: string): boolean {
    const trimmed = (value || '').trim();
    if (!trimmed) {
      return false;
    }

    const parts = trimmed.split('.');
    return parts.length === 3 && parts.every(part => part.length > 0);
  }

  finish() {
    this.router.navigate(['/dashboard']);
  }
}
