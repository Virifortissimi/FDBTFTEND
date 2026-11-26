import { Component, AfterViewInit, OnInit, inject, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../../../../shared/directives/reveal.directive';
import { StaggerDirective } from '../../../../shared/directives/stagger.directive';
import { ParticleFieldComponent } from '../../../../shared/components/particle-field/particle-field.component';
import { AuthService } from '../../../../core/services/auth.service';
import { SeoService } from '../../../../core/services/seo.service';

@Component({
    selector: 'app-home-page',
    imports: [CommonModule, RouterLink, RevealDirective, StaggerDirective, ParticleFieldComponent],
    templateUrl: './home-page.component.html'
})
export class HomePageComponent implements OnInit, AfterViewInit {
  private seoService = inject(SeoService);
  private platformId = inject(PLATFORM_ID);
  readonly authService = inject(AuthService);

  get primaryHeroCta() {
    return this.authService.token()
      ? { label: 'Go to Dashboard', link: '/dashboard' }
      : { label: "Start for Free — It's Easy", link: '/auth/register' };
  }

  get recipeChatCta() {
    return this.authService.token()
      ? { label: 'Open Recipe Chat', link: '/recipe-chat' }
      : { label: 'Browse Recipes', link: '/recipes' };
  }

  get mealPlanCta() {
    return this.authService.token()
      ? { label: 'Plan My Week', link: '/meal-planner' }
      : { label: 'Start My Free Plan', link: '/auth/register' };
  }

  get africanChefCta() {
    return this.authService.token()
      ? { label: 'Open African Recipe Chat', link: '/recipe-chat' }
      : { label: 'Browse Recipes', link: '/recipes' };
  }

  get finalCta() {
    return this.authService.token()
      ? { label: 'Open My Dashboard', link: '/dashboard' }
      : { label: 'Create My Free Account', link: '/auth/register' };
  }

  ngOnInit() {
    this.seoService.setPageMeta({
      title: 'FoodBot: AI Meal Planning and Nutrition for Nigerian Food',
      description: 'FoodBot plans your meals, builds your shopping list, answers recipe questions and tracks your nutrition. Built around Nigerian and African food. Free to start.',
      url: '/'
    });
  }
  /** The product tour: one row per screen, with what it does for you. */
  tour = [
    {
      overline: 'Recipes and Chef Kora',
      title: 'Know what to cook tonight.',
      body: 'Browse Nigerian dishes with ingredients and a step-by-step method, or tell Chef Kora what is in your kitchen and get a recipe to match.',
      points: ['Ingredients, allergens and method for every dish', 'Save the ones you love', 'Ask for swaps when you are missing something'],
      image: 'assets/images/app/recipe.webp',
      alt: 'A Jollof Rice recipe in the FoodBot app with ingredients and method',
      tint: 'linear-gradient(135deg, #E8FAF0, #C2F0D7)',
      link: '/recipes',
      linkLabel: 'Browse recipes'
    },
    {
      overline: 'Health tracking',
      title: 'See your day at a glance.',
      body: 'Log a meal, a glass of water or a walk in seconds and watch your calories, protein, carbs and fat against the targets set for you.',
      points: ['Targets worked out from your goal and activity', 'Food, water and exercise in one place', 'A streak that rewards showing up'],
      image: 'assets/images/app/tracking.webp',
      alt: 'The FoodBot tracking screen with calories, protein, carbs and fat rings',
      tint: 'linear-gradient(135deg, #FFF4E5, #FDE3C0)',
      link: '/nutrition',
      linkLabel: 'Start tracking'
    },
    {
      overline: 'Meal plan and shopping list',
      title: 'One list for the whole week.',
      body: 'FoodBot plans your week of meals, then turns the plan into a shopping list grouped by category, so one trip to the market covers everything.',
      points: ['A weekly plan built around your preferences', 'Swap or edit any meal', 'Tick items off as you shop'],
      image: 'assets/images/app/shopping.webp',
      alt: 'A FoodBot shopping list grouped by category with items ticked off',
      tint: 'linear-gradient(135deg, #E9F1FF, #CFE0FF)',
      link: '/meal-planner',
      linkLabel: 'Plan my week'
    },
    {
      overline: 'AI Coach',
      title: 'Advice when you need it.',
      body: 'Ask about meals, habits, macros or grocery choices and get practical, judgement-free guidance. Included on paid plans.',
      points: ['Answers in plain language', 'Suggestions that fit local, affordable food', 'Not a substitute for your doctor'],
      image: 'assets/images/app/coach.webp',
      alt: 'A conversation with the FoodBot AI Coach about what to eat after a workout',
      tint: 'linear-gradient(135deg, #F1ECFF, #DDD2FF)',
      link: '/pricing',
      linkLabel: 'See plans'
    }
  ];

  steps = [
    { title: 'Tell us about you', body: 'Your goal, your activity level and what you like to eat. It takes about a minute.' },
    { title: 'Get your week', body: 'FoodBot builds a meal plan and a shopping list to match, and Chef Kora answers recipe questions along the way.' },
    { title: 'Cook, log, repeat', body: 'Follow the recipes, log what you eat and see how each day adds up against your targets.' }
  ];

  betaCards: { icon: string; title: string; points: string[]; link?: string; linkLabel?: string }[] = [
    {
      icon: '✅',
      title: 'What works today',
      points: [
        'AI weekly meal plans and shopping lists',
        'Recipe chat with Chef Kora',
        'Meal, water and exercise tracking',
        'Courses, glossary and achievement badges'
      ],
      link: '/auth/register',
      linkLabel: 'Create a free account'
    },
    {
      icon: '🛠️',
      title: 'What we are working on',
      points: [
        'Android and iOS apps',
        'More recipes from across Africa',
        'Smarter insights from your tracking'
      ]
    },
    {
      icon: '💬',
      title: 'Help shape FoodBot',
      points: [
        'Tell us what is confusing or missing',
        'Report anything that breaks',
        'Suggest the dishes you want to see'
      ],
      link: '/contact',
      linkLabel: 'Send us feedback'
    }
  ];

  /**
   * Real user stories only. Add an entry here once a user has agreed to be quoted;
   * the section on the home page stays hidden while this is empty.
   */
  testimonials: { name: string; role: string; quote: string }[] = [];

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      requestAnimationFrame(() => {
        setTimeout(() => document.querySelector('.hero-section')?.classList.add('hero-ready'), 60);
      });
    }
  }
}
