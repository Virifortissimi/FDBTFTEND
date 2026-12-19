import { Component, DestroyRef, OnInit, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NutritionLog, NutritionService } from '../../../../core/services/nutrition.service';
import { SeoService } from '../../../../core/services/seo.service';
import { ToastService } from '../../../../core/services/toast.service';
import { EntitlementService } from '../../../../core/services/entitlement.service';
import { PhotoMealLogComponent } from '../../components/photo-meal-log/photo-meal-log.component';
import { WaterGoalComponent } from '../../../../shared/components/water-goal/water-goal.component';

@Component({
    selector: 'app-nutrition-dashboard',
    imports: [CommonModule, FormsModule, DecimalPipe, DatePipe, PhotoMealLogComponent, WaterGoalComponent],
    templateUrl: './nutrition-dashboard.component.html',
    styleUrl: './nutrition-dashboard.component.css'
})
export class NutritionDashboardComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private seoService = inject(SeoService);
  private toastService = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private entitlementService = inject(EntitlementService);

  showPhotoLog = false;
  /** Shown when the server has photo logging on: allowed, or out of today's allowance (so the upsell can show). */
  readonly photoLogVisible = computed(() => {
    const entitlement = this.entitlementService.entitlements()?.photoMealEstimate;
    return !!entitlement && (entitlement.allowed || entitlement.dailyLimit != null);
  });

  today = new Date();
  showAddModal = false;
  showWaterModal = false;
  showExerciseModal = false;
  stravaBusy = false;

  newEntry: Partial<NutritionLog> = { type: 'Dinner' };
  newWaterAmount = 500;
  newExerciseEntry: { activity?: string; durationMin?: number; caloriesBurned?: number } = {};
  foodPresetSearch = '';
  readonly waterAmountPresets = [250, 500, 750, 1000];
  readonly foodPresets = [
    { name: 'Jollof Rice with Chicken', type: 'Lunch', calories: 620, protein: 32, carbs: 74, fat: 18 },
    { name: 'Oats with Banana', type: 'Breakfast', calories: 340, protein: 12, carbs: 58, fat: 8 },
    { name: 'Grilled Fish and Plantain', type: 'Dinner', calories: 520, protein: 38, carbs: 48, fat: 16 },
    { name: 'Greek Yogurt Bowl', type: 'Snack', calories: 220, protein: 18, carbs: 22, fat: 7 },
    { name: 'Egusi Soup with Swallow', type: 'Dinner', calories: 700, protein: 30, carbs: 60, fat: 34 },
    { name: 'Avocado Egg Toast', type: 'Breakfast', calories: 410, protein: 19, carbs: 34, fat: 22 }
  ];
  readonly exercisePresets = [
    { activity: 'Brisk walk', durationMin: 30, caloriesBurned: 140 },
    { activity: 'Strength training', durationMin: 45, caloriesBurned: 260 },
    { activity: 'Cycling', durationMin: 30, caloriesBurned: 240 },
    { activity: 'Yoga', durationMin: 25, caloriesBurned: 90 },
    { activity: 'Run', durationMin: 20, caloriesBurned: 220 },
    { activity: 'Dance workout', durationMin: 30, caloriesBurned: 210 }
  ];

  constructor(public nutritionService: NutritionService) { }

  ngOnInit() {
    this.seoService.setNoIndex();
    this.nutritionService.getTodayData().subscribe();
    this.entitlementService.fetchEntitlements().subscribe({ error: () => undefined });
    this.handleStravaReturn();
  }

  onPhotoMealLogged(): void {
    this.entitlementService.fetchEntitlements().subscribe({ error: () => undefined });
  }

  get mealLogs() {
    return this.nutritionService.todayLogs().filter(entry => entry.type === 'meal');
  }

  get waterLogs() {
    return this.nutritionService.todayLogs().filter(entry => entry.type === 'water');
  }

  get exerciseLogs() {
    return this.nutritionService.todayLogs().filter(entry => entry.type === 'exercise');
  }

  get totals() {
    const logs = this.mealLogs;
    return logs.reduce((acc, e) => ({
      calories: acc.calories + e.calories,
      protein: acc.protein + (e.protein || 0),
      carbs: acc.carbs + (e.carbs || 0),
      fat: acc.fat + (e.fat || 0),
    }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
  }

  get exerciseTotals() {
    return this.exerciseLogs.reduce((acc, entry) => ({
      durationMin: acc.durationMin + Number(entry.durationMin || 0),
      caloriesBurned: acc.caloriesBurned + Number(entry.caloriesBurned || 0)
    }), { durationMin: 0, caloriesBurned: 0 });
  }

  get waterTotalMl() {
    return this.waterLogs.reduce((acc, entry) => acc + Number(entry.amountMl || 0), 0);
  }

  get waterTotalLitres() {
    return (this.waterTotalMl / 1000).toFixed(1);
  }

  get goals() {
    return this.nutritionService.goals() || { calories: 2000, protein: 150, carbs: 200, fat: 65 };
  }

  get calorieProgress() {
    return Math.min((this.totals.calories / this.goals.calories) * 100, 100);
  }

  get macros() {
    return [
      { label: 'Protein', current: this.totals.protein, goal: this.goals.protein, color: 'var(--chart-1)' },
      { label: 'Carbs', current: this.totals.carbs, goal: this.goals.carbs, color: 'var(--chart-4)' },
      { label: 'Fat', current: this.totals.fat, goal: this.goals.fat, color: 'var(--chart-3)' },
    ];
  }

  get filteredFoodPresets() {
    const query = this.foodPresetSearch.trim().toLowerCase();
    if (!query) {
      return this.foodPresets;
    }

    return this.foodPresets.filter(preset =>
      preset.name.toLowerCase().includes(query) ||
      preset.type.toLowerCase().includes(query)
    );
  }

  applyFoodPreset(preset: typeof this.foodPresets[number]) {
    this.newEntry = { ...preset };
  }

  applyExercisePreset(preset: typeof this.exercisePresets[number]) {
    this.newExerciseEntry = { ...preset };
  }

  addEntry() {
    if (!this.newEntry.name || !this.newEntry.calories) return;

    this.nutritionService.logMeal({
      name: this.newEntry.name!,
      type: this.newEntry.type || 'Snack',
      calories: Number(this.newEntry.calories) || 0,
      protein: Number(this.newEntry.protein) || 0,
      carbs: Number(this.newEntry.carbs) || 0,
      fat: Number(this.newEntry.fat) || 0,
      durationMin: 0,
      caloriesBurned: 0,
      source: 'manual'
    }).subscribe({
      next: () => this.toastService.success('Meal logged successfully!'),
      error: () => this.toastService.error('Failed to log meal.')
    });

    this.newEntry = { type: 'Dinner' };
    this.showAddModal = false;
  }

  addExerciseEntry() {
    if (!this.newExerciseEntry.activity || !this.newExerciseEntry.durationMin) {
      return;
    }

    this.nutritionService.logExercise({
      activity: this.newExerciseEntry.activity,
      durationMin: Number(this.newExerciseEntry.durationMin),
      caloriesBurned: this.newExerciseEntry.caloriesBurned ? Number(this.newExerciseEntry.caloriesBurned) : null
    }).subscribe({
      next: () => this.toastService.success('Exercise logged successfully!'),
      error: () => this.toastService.error('Failed to log exercise.')
    });

    this.newExerciseEntry = {};
    this.showExerciseModal = false;
  }

  addWaterEntry() {
    if (!this.newWaterAmount || Number(this.newWaterAmount) <= 0) {
      return;
    }

    this.nutritionService.logWater({
      amountMl: Number(this.newWaterAmount)
    }).subscribe({
      next: () => this.toastService.success('Water logged successfully!'),
      error: () => this.toastService.error('Failed to log water.')
    });

    this.newWaterAmount = 500;
    this.showWaterModal = false;
  }

  quickAddWater(amountMl: number) {
    this.nutritionService.logWater({ amountMl }).subscribe({
      next: () => this.toastService.success(`${amountMl}ml of water logged.`),
      error: () => this.toastService.error('Failed to log water.')
    });
  }

  deleteEntry(id: string) {
    this.nutritionService.deleteLog(id).subscribe({
      next: () => this.toastService.success('Log deleted.'),
      error: () => this.toastService.error('Failed to delete log.')
    });
  }

  connectStrava() {
    this.stravaBusy = true;
    this.nutritionService.getStravaConnectUrl().subscribe({
      next: response => {
        this.stravaBusy = false;
        const url = response?.data?.url;
        if (!url) {
          this.toastService.error('Strava connect URL is unavailable.');
          return;
        }

        window.location.href = url;
      },
      error: () => {
        this.stravaBusy = false;
        this.toastService.error('Failed to start Strava connection.');
      }
    });
  }

  importStrava(daysBack = 14) {
    this.stravaBusy = true;
    this.nutritionService.importStrava(daysBack).subscribe({
      next: response => {
        this.stravaBusy = false;
        const importedCount = Number(response?.data?.importedCount ?? 0);
        const skippedCount = Number(response?.data?.skippedCount ?? 0);
        this.toastService.success(`Imported ${importedCount} activity${importedCount === 1 ? '' : 'ies'}${skippedCount ? `, skipped ${skippedCount}` : ''}.`);
      },
      error: () => {
        this.stravaBusy = false;
        this.toastService.error('Failed to import Strava activities.');
      }
    });
  }

  disconnectStrava() {
    this.stravaBusy = true;
    this.nutritionService.disconnectStrava().subscribe({
      next: () => {
        this.stravaBusy = false;
        this.toastService.success('Strava disconnected.');
        this.nutritionService.getTodayData().subscribe();
      },
      error: () => {
        this.stravaBusy = false;
        this.toastService.error('Failed to disconnect Strava.');
      }
    });
  }

  private handleStravaReturn() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const code = params.get('code');
      const state = params.get('state');
      const error = params.get('error');

      if (error) {
        this.toastService.error('Strava authorization was cancelled or failed.');
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: {},
          replaceUrl: true
        });
        return;
      }

      if (!code) {
        return;
      }

      this.stravaBusy = true;
      this.nutritionService.connectStrava(code, state).subscribe({
        next: () => {
          this.stravaBusy = false;
          this.toastService.success('Strava connected. Importing recent workouts...');
          this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {},
            replaceUrl: true
          });
          this.importStrava(14);
        },
        error: () => {
          this.stravaBusy = false;
          this.toastService.error('Failed to finish Strava connection.');
          this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {},
            replaceUrl: true
          });
        }
      });
    });
  }
}
