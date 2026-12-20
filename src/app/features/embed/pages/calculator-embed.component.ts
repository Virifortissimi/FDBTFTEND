import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ACTIVITY_LABELS, ActivityLevel, GOAL_LABELS, Goal, Sex, calculateNutritionTargets
} from '../../../core/nutrition-targets';
import { foodbotLink, readEmbedOptions, reportEmbedHeight } from '../embed-host';

/**
 * Embeddable calorie and macro calculator. Works entirely in the browser: nothing a
 * visitor types is sent anywhere.
 */
@Component({
  selector: 'app-calculator-embed',
  imports: [FormsModule],
  styleUrls: ['./embed.css', './calculator-embed.component.css'],
  template: `
    <section class="fb-embed" [style.--fb-embed-accent]="options.accent">
      <header class="fb-embed__header">
        <div>
          <p class="fb-embed__eyebrow">Daily targets</p>
          <h1 class="fb-embed__title">Calorie and macro calculator</h1>
        </div>
        @if (options.testMode) {
          <span class="fb-embed__test">Test mode</span>
        }
      </header>

      <form class="fb-embed__form" (submit)="$event.preventDefault()">
        <fieldset class="fb-embed__choice">
          <legend>Sex</legend>
          <label><input type="radio" name="sex" value="female" [ngModel]="sex()" (ngModelChange)="sex.set($event)"> Female</label>
          <label><input type="radio" name="sex" value="male" [ngModel]="sex()" (ngModelChange)="sex.set($event)"> Male</label>
        </fieldset>

        <label class="fb-embed__field">
          <span>Age</span>
          <input type="number" name="age" inputmode="numeric" min="13" max="100" [ngModel]="age()" (ngModelChange)="age.set($event)">
        </label>
        <label class="fb-embed__field">
          <span>Height (cm)</span>
          <input type="number" name="height" inputmode="decimal" min="100" max="250" [ngModel]="height()" (ngModelChange)="height.set($event)">
        </label>
        <label class="fb-embed__field">
          <span>Weight (kg)</span>
          <input type="number" name="weight" inputmode="decimal" min="30" max="300" [ngModel]="weight()" (ngModelChange)="weight.set($event)">
        </label>
        <label class="fb-embed__field">
          <span>Activity</span>
          <select name="activity" [ngModel]="activity()" (ngModelChange)="activity.set($event)">
            @for (level of activityLevels; track level) {
              <option [value]="level">{{ activityLabels[level] }}</option>
            }
          </select>
        </label>
        <label class="fb-embed__field">
          <span>Goal</span>
          <select name="goal" [ngModel]="goal()" (ngModelChange)="goal.set($event)">
            @for (item of goals; track item) {
              <option [value]="item">{{ goalLabels[item] }}</option>
            }
          </select>
        </label>
      </form>

      @if (targets(); as result) {
        <div class="fb-embed__result" aria-live="polite">
          <div class="fb-embed__calories">
            <strong>{{ result.calories }}</strong>
            <span>calories a day</span>
          </div>
          <dl class="fb-embed__macros">
            <div><dt>Protein</dt><dd>{{ result.proteinG }} g</dd></div>
            <div><dt>Carbs</dt><dd>{{ result.carbsG }} g</dd></div>
            <div><dt>Fat</dt><dd>{{ result.fatG }} g</dd></div>
          </dl>
        </div>
      } @else {
        <p class="fb-embed__hint" aria-live="polite">Enter your age, height and weight to see your targets.</p>
      }

      <footer class="fb-embed__footer">
        <a class="fb-embed__cta" [href]="signUpLink" target="_blank" rel="noopener">Get a meal plan for these targets</a>
        <p class="fb-embed__small">
          An estimate for healthy adults, not medical advice.
          <a [href]="homeLink" target="_blank" rel="noopener">Powered by FoodBot</a>
        </p>
      </footer>
    </section>
  `
})
export class CalculatorEmbedComponent {
  readonly options = readEmbedOptions();
  readonly signUpLink = foodbotLink('/auth/register', this.options);
  readonly homeLink = foodbotLink('/', this.options);

  readonly activityLevels: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'very_active'];
  readonly goals: Goal[] = ['lose', 'maintain', 'gain'];
  readonly activityLabels = ACTIVITY_LABELS;
  readonly goalLabels = GOAL_LABELS;

  readonly sex = signal<Sex>('female');
  readonly age = signal<number | null>(null);
  readonly height = signal<number | null>(null);
  readonly weight = signal<number | null>(null);
  readonly activity = signal<ActivityLevel>('light');
  readonly goal = signal<Goal>('lose');

  readonly targets = computed(() => calculateNutritionTargets({
    sex: this.sex(),
    ageYears: Number(this.age()),
    heightCm: Number(this.height()),
    weightKg: Number(this.weight()),
    activityLevel: this.activity(),
    goal: this.goal()
  }));

  constructor() {
    reportEmbedHeight();
  }
}
