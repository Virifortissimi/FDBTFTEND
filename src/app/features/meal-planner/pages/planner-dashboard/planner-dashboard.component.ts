import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DragDropModule, CdkDragDrop, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { MealPlanService, Meal, DayPlan, MealPlanDto, PlannedIngredient } from '../../services/meal-plan.service';
import { MealPlanGenerationComponent } from '../../components/meal-plan-generation/meal-plan-generation.component';
import { ShoppingPreviewDialogComponent } from '../../components/shopping-preview-dialog/shopping-preview-dialog.component';
import { ServingsStepperComponent } from '../../../../shared/components/servings-stepper/servings-stepper.component';
import { StatusChipComponent } from '../../../../shared/components/status-chip/status-chip.component';
import { AcceptMealPlanResultDto, PantryChangeDto } from '../../services/meal-plan.service';
import { toApiError } from '../../../../core/api/unwrap';
import { ToastService } from '../../../../core/services/toast.service';
import { inject } from '@angular/core';
import { EntitlementService } from '../../../../core/services/entitlement.service';

@Component({
    selector: 'app-planner-dashboard',
    imports: [CommonModule, RouterLink, DragDropModule, MealPlanGenerationComponent, ShoppingPreviewDialogComponent, ServingsStepperComponent, StatusChipComponent],
    templateUrl: './planner-dashboard.component.html',
    styleUrl: './planner-dashboard.component.css'
})
export class PlannerDashboardComponent implements OnInit {
  showGenerationModal = signal(false);
  shareMenuOpen = signal(false);
  selectedDay = signal<DayPlan | null>(null);
  selectedMeal = signal<Meal | null>(null);
  regenerating = signal(false);
  hasStructuredPlan = false;
  /** The server plan's id and status (draft | accepted | archived); empty until a saved plan loads. */
  readonly planId = signal('');
  readonly planStatus = signal('accepted');
  readonly showShoppingPreview = signal(false);
  /** Servings eaten for "Cooked it" in the meal dialog. */
  readonly cookServings = signal(1);
  readonly mealBusy = signal(false);
  private planName = 'Weekly Plan';
  private planWeekStart = PlannerDashboardComponent.currentMonday();
  private toastService = inject(ToastService);
  private entitlementService = inject(EntitlementService);
  private readonly dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  private readonly mealThemePalette: Record<string, Array<{
    cardBackground: string;
    borderColor: string;
    shadowColor: string;
    tagBackground: string;
    tagColor: string;
    metaColor: string;
  }>> = {
    breakfast: [
      {
        cardBackground: 'var(--surface-base)',
        borderColor: 'var(--border-subtle)',
        shadowColor: 'none',
        tagBackground: 'var(--color-warning-tint)',
        tagColor: 'var(--ink-primary)',
        metaColor: 'var(--ink-secondary)'
      }
    ],
    lunch: [
      {
        cardBackground: 'var(--surface-base)',
        borderColor: 'var(--border-subtle)',
        shadowColor: 'none',
        tagBackground: 'var(--accent-tint)',
        tagColor: 'var(--ink-primary)',
        metaColor: 'var(--ink-secondary)'
      }
    ],
    dinner: [
      {
        cardBackground: 'var(--surface-base)',
        borderColor: 'var(--border-subtle)',
        shadowColor: 'none',
        tagBackground: 'var(--color-info-tint)',
        tagColor: 'var(--ink-primary)',
        metaColor: 'var(--ink-secondary)'
      }
    ],
    snack: [
      {
        cardBackground: 'var(--surface-base)',
        borderColor: 'var(--border-subtle)',
        shadowColor: 'none',
        tagBackground: 'var(--surface-subtle)',
        tagColor: 'var(--ink-primary)',
        metaColor: 'var(--ink-secondary)'
      }
    ],
    meal: [
      {
        cardBackground: 'var(--surface-base)',
        borderColor: 'var(--border-subtle)',
        shadowColor: 'none',
        tagBackground: 'var(--surface-subtle)',
        tagColor: 'var(--ink-primary)',
        metaColor: 'var(--ink-secondary)'
      }
    ]
  };
  readonly entitlements = computed(() => this.entitlementService.entitlements());
  readonly plannerBlocked = computed(() => {
    const entitlements = this.entitlements();
    return !!entitlements && !entitlements.manualMealPlanEditing.allowed;
  });
  readonly canGeneratePlan = computed(() => {
    const entitlement = this.entitlements()?.mealPlannerGeneration;
    if (!entitlement) {
      return false;
    }

    return entitlement.unlimited || entitlement.allowed;
  });
  readonly generationQuotaCopy = computed(() => {
    const entitlements = this.entitlements();
    const generation = entitlements?.mealPlannerGeneration;

    if (!entitlements || !generation) {
      return '';
    }

    if (generation.unlimited) {
      return 'Unlimited meal-plan generation on your current plan.';
    }

    if (entitlements.planKey === 'free') {
      return generation.message || 'Upgrade to Pro to unlock Meal Planner.';
    }

    return `${generation.weeklyRemaining ?? 0} weekly plans left • ${generation.monthlyRemaining ?? 0} monthly plans left`;
  });
  weekDays: DayPlan[] = [
    {
      name: 'Mon', meals: [
        { id: '1', title: 'Avocado Toast & Egg', type: 'Breakfast', time: 10, calories: 350 },
        { id: '2', title: 'Grilled Chicken Salad', type: 'Lunch', time: 15, calories: 420 },
        { id: '3', title: 'Salmon & Steamed Broccoli', type: 'Dinner', time: 25, calories: 540 },
      ]
    },
    {
      name: 'Tue', meals: [
        { id: '4', title: 'Greek Yogurt & Berries', type: 'Breakfast', time: 5, calories: 180 },
        { id: '5', title: 'Turkey Wrap', type: 'Lunch', time: 12, calories: 380 },
        { id: '6', title: 'Pasta Primavera', type: 'Dinner', time: 30, calories: 620 },
      ]
    },
    {
      name: 'Wed', meals: [
        { id: '7', title: 'Smoothie Bowl', type: 'Breakfast', time: 8, calories: 310 },
        { id: '8', title: 'Tuna Salad Sandwich', type: 'Lunch', time: 10, calories: 450 },
      ]
    },
    {
      name: 'Thu', meals: [
        { id: '9', title: 'Oatmeal & Banana', type: 'Breakfast', time: 8, calories: 290 },
        { id: '10', title: 'Lentil Soup', type: 'Lunch', time: 20, calories: 360 },
        { id: '11', title: 'Beef Stir-fry', type: 'Dinner', time: 20, calories: 580 },
      ]
    },
    {
      name: 'Fri', meals: [
        { id: '12', title: 'Scrambled Eggs & Toast', type: 'Breakfast', time: 8, calories: 320 },
        { id: '13', title: 'Caesar Salad', type: 'Lunch', time: 10, calories: 390 },
      ]
    },
    {
      name: 'Sat', meals: [
        { id: '14', title: 'Pancakes & Maple Syrup', type: 'Breakfast', time: 20, calories: 450 },
        { id: '15', title: 'Veggie Burger', type: 'Lunch', time: 15, calories: 420 },
        { id: '16', title: 'BBQ Ribs & Coleslaw', type: 'Dinner', time: 45, calories: 780 },
      ]
    },
    {
      name: 'Sun', meals: [
        { id: '17', title: 'French Toast', type: 'Breakfast', time: 15, calories: 380 },
        { id: '18', title: 'Roast Chicken & Veggies', type: 'Dinner', time: 60, calories: 650 },
      ]
    },
  ];

  get isPlanEmpty(): boolean {
    return this.weekDays.every(day => day.meals.length === 0);
  }

  get weeklyCalories(): number {
    return this.weekDays.reduce((total, day) =>
      total + day.meals.reduce((d, m) => d + m.calories, 0), 0);
  }

  sumCal(acc: number, meal: Meal): number {
    return acc + (meal.calories || 0);
  }

  openDayDetails(day: DayPlan): void {
    this.selectedDay.set(day);
  }

  closeDayDetails(): void {
    this.selectedDay.set(null);
  }

  closeMealDetails(): void {
    this.selectedMeal.set(null);
  }

  getMealTheme(meal: Meal): {
    cardBackground: string;
    borderColor: string;
    shadowColor: string;
    tagBackground: string;
    tagColor: string;
    metaColor: string;
  } {
    const normalizedType = (meal.type || 'Meal').trim().toLowerCase();
    const groupKey = normalizedType.includes('breakfast')
      ? 'breakfast'
      : normalizedType.includes('lunch')
        ? 'lunch'
        : normalizedType.includes('dinner')
          ? 'dinner'
          : normalizedType.includes('snack')
            ? 'snack'
            : 'meal';
    const palette = this.mealThemePalette[groupKey] ?? this.mealThemePalette['meal'];
    const hashSeed = `${meal.title}-${meal.type}-${meal.calories}`;
    const paletteIndex = this.hashString(hashSeed) % palette.length;
    return palette[paletteIndex];
  }

  getMealEmoji(meal: Meal): string {
    const normalizedType = (meal.type || 'Meal').trim().toLowerCase();
    if (normalizedType.includes('breakfast')) return '\u{1F305}';
    if (normalizedType.includes('lunch')) return '\u2600\uFE0F';
    if (normalizedType.includes('dinner')) return '\u{1F319}';
    if (normalizedType.includes('snack')) return '\u{1F34E}';
    return '\u{1F37D}\uFE0F';
  }


  constructor(private mealPlanService: MealPlanService) { }

  ngOnInit() {
    this.entitlementService.fetchEntitlements().subscribe({
      next: () => {
        if (!this.plannerBlocked()) {
          this.loadPlan();
          return;
        }

        this.toastService.info(this.entitlements()?.mealPlannerGeneration.message || 'Meal Planner is not available on your current plan.');
      },
      error: () => {
        this.loadPlan();
      }
    });
  }

  loadPlan() {
    const cached = this.mealPlanService.getCachedCurrentPlan();
    if (cached?.success && cached.data) {
      this.applyPlan(cached.data);
    }

    this.mealPlanService.getCurrentPlan().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.applyPlan(res.data);
        }
      }
    });
  }

  /** Structured days are the source of truth; older plans fall back to parsing planData. */
  private applyPlan(plan: MealPlanDto): void {
    if (plan.id && plan.id !== '00000000-0000-0000-0000-000000000000') {
      this.planName = plan.name || this.planName;
      this.planWeekStart = MealPlanService.dateOnly(plan.weekStart);
      this.planId.set(plan.id);
      this.planStatus.set(plan.status || 'accepted');
    }

    const structured = MealPlanService.toDayPlans(plan);
    if (structured) {
      this.hasStructuredPlan = true;
      this.weekDays = structured;
      return;
    }

    if (plan.planData) {
      const normalizedPlan = this.normalizePlanPayload(plan);
      if (normalizedPlan) {
        this.weekDays = normalizedPlan;
      }
    }
  }

  drop(event: CdkDragDrop<Meal[]>) {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex,
      );
    }
    this.savePlan();
  }

  savePlan() {
    if (this.plannerBlocked()) {
      this.toastService.warning(this.entitlements()?.manualMealPlanEditing.message || 'Meal Planner is not available on your current plan.');
      return;
    }

    this.mealPlanService.updateDays(this.planName, this.planWeekStart, MealPlanService.toDayInputs(this.weekDays)).subscribe({
      next: (res) => {
        if (res?.data) {
          this.applyPlan(res.data);
        }
        this.toastService.success('Meal plan saved!');
      },
      error: (error) => this.toastService.error(this.getApiErrorMessage(error, 'Failed to save meal plan.'))
    });
  }

  onPlanGenerated(data: any) {
    this.showGenerationModal.set(false);
    // The server already stored the structured plan; just show it.
    const structured = MealPlanService.toDayPlans(data);
    if (structured || this.normalizePlanPayload(data)) {
      this.applyPlan(data);
      this.toastService.success('AI meal plan generated. Check it suits you before cooking.');
      this.entitlementService.fetchEntitlements().subscribe();
      return;
    }

    this.toastService.error('Generated plan format was invalid.');
  }

  readonly canRegenerate = computed(() => {
    const entitlement = this.entitlements()?.mealPlanRegeneration;
    return !entitlement || entitlement.unlimited || entitlement.allowed;
  });

  /** Replaces one day (mealIndex omitted) or one meal in place; this does not use a generation credit. */
  regenerate(day: DayPlan, meal?: Meal): void {
    const dayIndex = this.weekDays.indexOf(day);
    if (dayIndex < 0 || this.regenerating()) {
      return;
    }

    if (!this.canRegenerate()) {
      this.toastService.warning(this.entitlements()?.mealPlanRegeneration?.message || "You've used today's regenerations.");
      return;
    }

    const mealIndex = meal ? day.meals.indexOf(meal) : null;
    this.regenerating.set(true);
    this.mealPlanService.regeneratePart(dayIndex, mealIndex).subscribe({
      next: (res) => {
        this.regenerating.set(false);
        if (res?.data) {
          this.applyPlan(res.data);
          const refreshedDay = this.weekDays[dayIndex] ?? null;
          this.selectedDay.set(refreshedDay);
          this.selectedMeal.set(null);
        }
        this.toastService.success(meal ? 'Meal regenerated.' : 'Day regenerated.');
        this.entitlementService.fetchEntitlements().subscribe();
      },
      error: (error) => {
        this.regenerating.set(false);
        this.toastService.error(this.getApiErrorMessage(error, 'Could not regenerate right now.'));
      }
    });
  }

  get pantryIngredientCount(): number {
    return this.hasStructuredPlan ? MealPlanService.pantryIngredientCount(this.weekDays) : 0;
  }

  /** Cook, skip and the shopping preview need a saved structured plan and a server meal id. */
  canTrack(meal: Meal | null): boolean {
    return !!meal && this.hasStructuredPlan && !!this.planId() && MealPlanService.isServerMealId(meal.id);
  }

  openShoppingPreview(): void {
    if (this.hasStructuredPlan && this.planId()) {
      this.showShoppingPreview.set(true);
    }
  }

  onPlanAccepted(result: AcceptMealPlanResultDto): void {
    this.showShoppingPreview.set(false);
    this.planStatus.set(result.plan.status);
    const added = result.diff.toAdd.length;
    const increased = result.diff.toIncrease.length;
    const parts = [
      added ? `${added} new item${added === 1 ? '' : 's'}` : '',
      increased ? `${increased} increased` : ''
    ].filter(Boolean);
    this.toastService.success(parts.length ? `Shopping list updated: ${parts.join(', ')}.` : 'Your shopping list already has everything.');
  }

  openMealDetails(meal: Meal, event?: Event): void {
    event?.stopPropagation();
    this.cookServings.set(meal.servingsEaten ?? 1);
    this.selectedMeal.set(meal);
  }

  cookMeal(meal: Meal): void {
    if (!this.canTrack(meal) || this.mealBusy()) {
      return;
    }

    const servings = this.cookServings();
    this.mealBusy.set(true);
    this.mealPlanService.cookMeal(this.planId(), meal.id, servings).subscribe({
      next: result => {
        this.mealBusy.set(false);
        meal.status = result.meal.status;
        meal.servingsEaten = result.meal.servingsEaten ?? servings;
        this.toastService.action(
          `Logged ${meal.title}: ${result.log.calories} kcal.${PlannerDashboardComponent.pantryNote(result.pantryChanges)}`,
          'Undo',
          () => this.undoCook(meal));
      },
      error: error => {
        this.mealBusy.set(false);
        this.toastService.error(toApiError(error, 'Could not log this meal.').message);
      }
    });
  }

  undoCook(meal: Meal): void {
    this.mealBusy.set(true);
    this.mealPlanService.undoCook(this.planId(), meal.id).subscribe({
      next: result => {
        this.mealBusy.set(false);
        meal.status = result.meal.status;
        meal.servingsEaten = null;
        this.toastService.info('Removed from your log.');
      },
      error: error => {
        this.mealBusy.set(false);
        this.toastService.error(toApiError(error, 'Could not undo.').message);
      }
    });
  }

  skipMeal(meal: Meal): void {
    this.setSkipped(meal, true);
  }

  unskipMeal(meal: Meal): void {
    this.setSkipped(meal, false);
  }

  private setSkipped(meal: Meal, skip: boolean): void {
    if (!this.canTrack(meal) || this.mealBusy()) {
      return;
    }

    this.mealBusy.set(true);
    const request = skip ? this.mealPlanService.skipMeal(this.planId(), meal.id) : this.mealPlanService.unskipMeal(this.planId(), meal.id);
    request.subscribe({
      next: state => {
        this.mealBusy.set(false);
        meal.status = state.status;
        if (skip) {
          this.toastService.action(`Skipped ${meal.title}.`, 'Undo', () => this.unskipMeal(meal), 'info');
        }
      },
      error: error => {
        this.mealBusy.set(false);
        this.toastService.error(toApiError(error, 'Could not update this meal.').message);
      }
    });
  }

  private static pantryNote(changes: PantryChangeDto[]): string {
    const used = changes.filter(change => change.action === 'removed').length;
    return used ? ` Used ${used} pantry item${used === 1 ? '' : 's'}.` : '';
  }

  dayFor(meal: Meal): DayPlan | undefined {
    return this.weekDays.find(day => day.meals.includes(meal));
  }

  formatIngredient(ingredient: PlannedIngredient): string {
    return MealPlanService.formatIngredient(ingredient);
  }

  private normalizePlanPayload(data: any): DayPlan[] | null {
    const parsed = this.parsePlanPayload(data);
    if (!parsed) return null;

    if (Array.isArray(parsed.weekDays)) {
      return parsed.weekDays.map((day: any, index: number) => this.normalizeDayPlan(day, index));
    }

    if (Array.isArray(parsed.days)) {
      return parsed.days.map((day: any, index: number) => this.normalizeDayPlan(day, index));
    }

    return null;
  }

  private parsePlanPayload(data: any): any | null {
    if (!data) return null;

    if (data.weekDays || data.days) return data;

    if (data.planData) {
      try {
        return JSON.parse(this.stripJsonCodeFence(data.planData));
      } catch {
        return null;
      }
    }

    return null;
  }

  private normalizeDayPlan(day: any, index: number): DayPlan {
    const dayNumber = Number(day?.day);
    const name = typeof day?.name === 'string' && day.name.trim()
      ? day.name.trim().substring(0, 3)
      : this.dayNames[((Number.isFinite(dayNumber) && dayNumber > 0 ? dayNumber - 1 : index) % this.dayNames.length)];

    return {
      name,
      meals: Array.isArray(day?.meals)
        ? day.meals.map((meal: any, mealIndex: number) => this.normalizeMeal(meal, index, mealIndex))
        : []
    };
  }

  private normalizeMeal(meal: any, dayIndex: number, mealIndex: number): Meal {
    return {
      id: String(meal?.id || `${dayIndex + 1}-${mealIndex + 1}-${Math.random().toString(36).substring(2, 8)}`),
      title: meal?.title || meal?.recipeName || meal?.name || 'Meal',
      type: this.capitalizeMealType(meal?.type || meal?.mealType || 'Meal'),
      time: Number(meal?.time || meal?.prepTimeMin || meal?.durationMinutes || 20),
      calories: Number(meal?.calories || meal?.caloriesKcal || 0)
    };
  }

  private stripJsonCodeFence(value: string): string {
    return String(value)
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }

  private capitalizeMealType(value: string): string {
    const normalized = String(value || 'Meal').trim();
    return normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : 'Meal';
  }

  toggleShareMenu(): void {
    this.shareMenuOpen.update(current => !current);
  }

  openGenerateModal(): void {
    if (!this.canGeneratePlan()) {
      this.toastService.warning(this.entitlements()?.mealPlannerGeneration.message || 'You have reached your Meal Planner limit for this period.');
      return;
    }

    this.showGenerationModal.set(true);
  }

  async sharePlan(): Promise<void> {
    const shareText = this.buildShareText();
    const shareUrl = this.getShareUrl();

    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      await navigator.share({
        title: 'My FoodBot Meal Plan',
        text: shareText,
        url: shareUrl
      });
      this.shareMenuOpen.set(false);
      return;
    }

    this.shareTo('whatsapp');
  }

  shareTo(target: 'whatsapp' | 'x' | 'facebook' | 'email' | 'copy'): void {
    const shareText = this.buildShareText();
    const shareUrl = this.getShareUrl();
    const encodedText = encodeURIComponent(shareText);
    const encodedUrl = encodeURIComponent(shareUrl);

    if (target === 'copy') {
      navigator.clipboard.writeText(`${shareText}\n${shareUrl}`).then(() => {
        this.toastService.success('Meal plan link copied.');
      });
      this.shareMenuOpen.set(false);
      return;
    }

    const destination = target === 'whatsapp'
      ? `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`
      : target === 'x'
        ? `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`
        : target === 'facebook'
          ? `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`
          : `mailto:?subject=${encodeURIComponent('My FoodBot Meal Plan')}&body=${encodeURIComponent(`${shareText}\n\n${shareUrl}`)}`;

    window.open(destination, '_blank', 'noopener,noreferrer');
    this.shareMenuOpen.set(false);
  }

  private buildShareText(): string {
    const daySummaries = this.weekDays
      .filter(day => day.meals.length > 0)
      .map(day => `${day.name}: ${day.meals.map(meal => meal.title).join(', ')}`)
      .slice(0, 4);

    return [
      'Here is my FoodBot meal plan for the week:',
      ...daySummaries,
      `${this.weeklyCalories.toLocaleString()} kcal planned for the week`
    ].join('\n');
  }

  private getShareUrl(): string {
    return typeof window === 'undefined'
      ? '/meal-planner'
      : `${window.location.origin}/meal-planner`;
  }

  private static currentMonday(): string {
    const today = new Date();
    const offset = (today.getDay() + 6) % 7;
    const monday = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - offset));
    return monday.toISOString().split('T')[0];
  }

  private hashString(value: string): number {
    let hash = 0;
    for (let index = 0; index < value.length; index++) {
      hash = ((hash << 5) - hash) + value.charCodeAt(index);
      hash |= 0;
    }

    return Math.abs(hash);
  }

  private getApiErrorMessage(error: any, fallback: string): string {
    return error?.error?.message
      || error?.error?.errors?.[0]
      || fallback;
  }
}
