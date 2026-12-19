import { Component, EventEmitter, OnInit, Output, computed, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MealPlanService } from '../../services/meal-plan.service';
import { ToastService } from '../../../../core/services/toast.service';
import { UserService } from '../../../../core/services/user.service';
import { EntitlementService } from '../../../../core/services/entitlement.service';
import { UpgradePromptComponent } from '../../../../shared/components/upgrade-prompt/upgrade-prompt.component';

@Component({
    selector: 'app-meal-plan-generation',
    imports: [CommonModule, FormsModule, UpgradePromptComponent],
    template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-6" style="background: rgba(17, 17, 17, 0.4);" (click)="close.emit()">
      <div class="relative w-full max-w-xl overflow-hidden border shadow-xl rounded" style="background: var(--surface-base); border-color: var(--border-subtle);"
           (click)="$event.stopPropagation()">

        @if (loading()) {
          <div class="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4" style="background: var(--surface-base);">
            <div class="w-10 h-10 border-4 border-[var(--green-100)] border-t-[var(--accent)] rounded-full animate-spin"></div>
            <div class="text-center space-y-1">
              <p class="type-title" style="margin: 0; font-size: 1rem;">Building your plan</p>
              <p class="type-body-s" style="margin: 0;">Balancing calories, preferences, and your week.</p>
            </div>
          </div>
        }

        <div class="relative z-10 p-8">
          <header class="mb-6">
            <h2 class="type-heading">Generate a meal plan</h2>
            <p class="type-body-s" style="margin-top: 0.5rem;">FoodBot builds the plan from your goals and preferences.</p>
          </header>

          <form (ngSubmit)="generate()" class="space-y-6">
            @if (savedPreferences().length > 0) {
              <section class="profile-preferences-panel">
                <div>
                  <p style="margin: 0; font-weight: 600; color: var(--ink-primary);">Using your profile preferences</p>
                  </div>
                <div class="profile-preference-chips">
                  @for (pref of savedPreferences(); track pref) {
                    <span>{{ pref }}</span>
                  }
                </div>
              </section>
            }

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div class="space-y-2">
                <label class="form-label" for="mpg-diet">Diet</label>
                <select id="mpg-diet" [(ngModel)]="request.dietaryType" name="dietaryType" class="form-input">
                  <option value="balanced">Balanced</option>
                  <option value="keto">Keto</option>
                  <option value="vegan">Vegan</option>
                  <option value="paleo">Paleo</option>
                  <option value="nigerian">Nigerian</option>
                </select>
              </div>

              <div class="space-y-2">
                <label class="form-label" for="mpg-calories">Daily calories</label>
                <div class="relative">
                  <input id="mpg-calories" type="number" [(ngModel)]="request.calorieTarget" name="calorieTarget"
                         class="form-input pr-12" placeholder="e.g. 2100">
                  <span class="absolute right-4 top-1/2 -translate-y-1/2 type-body-s" style="color: var(--ink-secondary);">kcal</span>
                </div>
              </div>
            </div>

            <div class="space-y-3">
              <p class="form-label">Length</p>
              <div class="flex gap-2">
                @for (d of [3, 7, 14]; track d) {
                  <button type="button" (click)="request.days = d"
                          [class.btn-dark]="request.days === d"
                          [class.btn-outline]="request.days !== d"
                          class="flex-1 btn-sm">
                    {{ d }} days
                  </button>
                }
              </div>
            </div>

            @if (pantryAware()) {
              <label class="flex items-center gap-2" style="font-size: 0.875rem; color: var(--ink-primary); cursor: pointer;">
                <input type="checkbox" [checked]="usePantry" (change)="usePantry = $any($event.target).checked" style="width: 1rem; height: 1rem; accent-color: var(--accent);">
                Use what's in my pantry first
              </label>
            } @else if (pantryAwareMessage()) {
              <app-upgrade-prompt [message]="pantryAwareMessage()"></app-upgrade-prompt>
            }

            <div class="pt-2 flex gap-3">
              <button type="button" (click)="close.emit()" class="flex-1 btn-outline">
                Cancel
              </button>
              <button type="submit" [disabled]="loading()" class="flex-[1.8] btn-green">
                @if (loading()) {
                  <span class="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                  Generating...
                } @else {
                  Generate plan
                }
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `,
    styles: [`
    :host { display: block; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .animate-spin { animation: spin 0.6s linear infinite; }
    .profile-preferences-panel {
      display: grid;
      gap: 0.875rem;
      padding: 1rem;
      border: 1px solid var(--green-100);
      border-radius: var(--radius);
      background: var(--accent-tint);
    }
    .profile-preference-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .profile-preference-chips span {
      display: inline-flex;
      align-items: center;
      min-height: 2rem;
      padding: 0.35rem 0.75rem;
      border-radius: var(--radius);
      border: 1px solid var(--border-subtle);
      background: var(--surface-base);
      color: var(--ink-primary);
      font-size: 0.8125rem;
      font-weight: 500;
    }
  `]
})
export class MealPlanGenerationComponent implements OnInit {
  private mealPlanService = inject(MealPlanService);
  private toastService = inject(ToastService);
  private userService = inject(UserService);
  private entitlementService = inject(EntitlementService);

  @Output() close = new EventEmitter<void>();
  @Output() generated = new EventEmitter<any>();
  loading = signal(false);
  savedPreferences = signal<string[]>([]);
  /** Pantry-aware generation is a plan feature; the server also ignores usePantry when it is not allowed. */
  readonly pantryAware = computed(() => !!this.entitlementService.entitlements()?.pantryAwarePlanning.allowed);
  readonly pantryAwareMessage = computed(() => this.entitlementService.entitlements()?.pantryAwarePlanning.message ?? '');
  usePantry = true;

  request = {
    dietaryType: 'balanced',
    allergies: [] as string[],
    calorieTarget: 2000,
    days: 7
  };

  ngOnInit(): void {
    const cachedProfile = this.userService.profile();
    if (cachedProfile) {
      this.applyProfileToRequest(cachedProfile);
    }

    this.userService.getProfile().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.applyProfileToRequest(res.data);
        }
      }
    });
  }

  generate() {
    this.loading.set(true);
    this.mealPlanService.generatePlan({ ...this.request, usePantry: this.pantryAware() && this.usePantry }).subscribe({
      next: (res) => {
        setTimeout(() => {
          this.loading.set(false);
          this.generated.emit(res.data);
          this.toastService.success('AI Plan Architected! Check your new schedule.');
        }, 800);
      },
      error: (err) => {
        this.loading.set(false);
        this.toastService.error(err.error?.message || err.error?.errors?.[0] || 'The AI Architect is busy. Please try again later.');
      }
    });
  }

  private resolveDietaryType(preferences: string[]): string {
    const normalized = preferences.map(pref => pref.trim().toLowerCase());
    if (normalized.includes('keto')) return 'keto';
    if (normalized.includes('vegan')) return 'vegan';
    if (normalized.includes('paleo')) return 'paleo';
    return 'balanced';
  }

  private applyProfileToRequest(profile: any): void {
    const goals = profile.goals ?? profile.Goals;
    const calories = Number(goals?.calories ?? goals?.Calories ?? 0);
    if (calories > 0) {
      this.request.calorieTarget = calories;
    }

    const preferences = ((profile.dietaryPreferences ?? profile.DietaryPreferences ?? []) as string[])
      .filter(pref => !!pref?.trim());
    this.savedPreferences.set(preferences);

    const resolvedDietaryType = this.resolveDietaryType(preferences);
    if (resolvedDietaryType !== 'balanced') {
      this.request.dietaryType = resolvedDietaryType;
    }
  }
}
