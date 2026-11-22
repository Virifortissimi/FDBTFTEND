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
  standalone: true,
  imports: [CommonModule, RouterLink, RevealDirective, StaggerDirective, ParticleFieldComponent],
  templateUrl: './home-page.component.html',
  styles: [`
    .food-gallery-item { transition: transform 500ms var(--ease-snap), filter 400ms var(--ease-drift); }
    .food-gallery-item:hover { transform: scale(1.05) rotate(-1deg); filter: brightness(1.08); z-index: 2; }
    .testimonial-card { transition: transform 380ms var(--ease-snap), box-shadow 380ms var(--ease-snap); }
    .testimonial-card:hover { transform: translateY(-6px); box-shadow: 0 20px 50px rgba(0,0,0,0.08); }
    .feature-icon-wrap { transition: transform 320ms var(--ease-spring), box-shadow 320ms var(--ease-snap); }
    .feature-icon-wrap:hover { transform: scale(1.15) rotate(-3deg); box-shadow: 0 8px 24px rgba(22,198,90,0.15); }
    .who-card { transition: transform 340ms var(--ease-snap), box-shadow 340ms var(--ease-snap), border-color 200ms; }
    .who-card:hover { transform: translateY(-5px); box-shadow: 0 16px 48px rgba(0,0,0,0.08); border-color: var(--green-100); }
    .hero-mini-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; margin-top: 1.5rem; padding-top: 1.25rem; border-top: 1px solid var(--border-faint); }
    .hero-mini-stat { min-width: 0; }
    .hero-mini-stat strong { display: block; color: var(--ink-primary); font-family: var(--font-display); font-size: 1.15rem; font-weight: 900; line-height: 1; }
    .hero-mini-stat span { display: block; margin-top: 0.35rem; color: var(--ink-tertiary); font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0; }
    .mobile-coming-section { position: relative; }
    .mobile-copy { max-width: 560px; }
    .mobile-platforms { display: flex; flex-wrap: wrap; gap: 0.75rem; }
    .platform-pill { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; padding: 0 1rem; border: 1px solid var(--border-subtle); border-radius: 999px; background: var(--surface-base); color: var(--ink-primary); font-weight: 800; box-shadow: 0 10px 30px rgba(0,0,0,0.05); }
    .platform-pill svg { color: var(--green-600); flex: 0 0 auto; }
    .mobile-mockup-stage { position: relative; min-height: 500px; display: flex; align-items: center; justify-content: center; overflow: visible; isolation: isolate; }
    .mobile-mockup-stage::before { content: ""; position: absolute; width: min(520px, 82vw); height: min(520px, 82vw); border-radius: 50%; background: radial-gradient(circle, rgba(22,198,90,0.2), rgba(245,158,11,0.1) 44%, rgba(255,255,255,0) 70%); transform: translate(6%, 3%); }
    .mobile-mockup-image { position: relative; z-index: 1; width: min(104%, 680px); max-width: none; display: block; filter: drop-shadow(0 28px 38px rgba(11,24,18,0.16)); }
    @media (min-width: 1024px) {
      .mobile-mockup-image { width: min(116%, 780px); transform: translateX(1.25rem) scale(1.02); }
    }
    @media (max-width: 767px) {
      .hero-mini-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .mobile-coming-section { padding: 5rem 0 !important; }
      .mobile-copy { max-width: none; }
      .mobile-mockup-stage { min-height: auto; margin-top: 1.5rem; }
      .mobile-mockup-image { width: min(108%, 480px); filter: drop-shadow(0 18px 24px rgba(11,24,18,0.14)); }
    }
    @keyframes float-soft { 0%, 100% { transform: translateY(0) rotate(1.5deg); } 50% { transform: translateY(-10px) rotate(1.5deg); } }
    .float-soft { animation: float-soft 5s ease-in-out infinite; }
    @keyframes wiggle { 0%, 100% { transform: rotate(0deg); } 25% { transform: rotate(-2deg); } 75% { transform: rotate(2deg); } }
    .wiggle-hover:hover { animation: wiggle 0.5s ease-in-out; }
  `]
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
  /** Facts about the free plan. Keep these in step with the pricing page and the API's plan limits. */
  heroFacts = [
    { value: '₦0', label: 'to get started' },
    { value: '6', label: 'tools in one app' },
    { value: '10', label: 'free recipe chats a day' }
  ];

  features = [
    { icon: '📅', title: 'Meal Planner', desc: 'Get a full weekly plan in minutes, tailored to your goals, taste and schedule. Then edit any meal you like.', link: '/meal-planner' },
    { icon: '🤖', title: 'AI Recipe Chat', desc: '"Hey Chef Kora, what can I make with chicken, rice and spinach?" Get real recipes from the ingredients you have.', link: '/recipe-chat' },
    { icon: '🧠', title: 'AI Coach', desc: 'Ask about meals, habits, macros and grocery choices and get practical, judgement-free guidance. Included on paid plans.', link: '/pricing' },
    { icon: '🛒', title: 'Smart Shopping Lists', desc: 'Your meal plan becomes a shopping list automatically. Tick items off as you shop, so nothing gets forgotten.', link: '/shopping-list' },
    { icon: '📊', title: 'Health Tracking', desc: 'Log meals, water and exercise in seconds. Watch your calories, protein, carbs and fat against your daily targets.', link: '/nutrition' },
    { icon: '📚', title: 'Learn & Grow', desc: 'Short, practical courses on meal prep, macros and mindful eating, plus a plain-English nutrition glossary.', link: '/learn' }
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

  whoCards = [
    { emoji: '🏋️‍♂️', title: 'Fitness Enthusiasts', desc: 'Hit your macros without the spreadsheet. Track protein, plan lean meals and see how your week adds up.' },
    { emoji: '👨‍👩‍👧‍👦', title: 'Busy Families', desc: 'Plan a week of dinners the whole family will eat, with the shopping list ready to go.' },
    { emoji: '🎓', title: 'Students on a Budget', desc: 'Eat well without breaking the bank. Ask Chef Kora for recipes that match what is already in your kitchen.' },
    { emoji: '🌱', title: 'Health-Conscious Eaters', desc: 'Whether you\'re vegan, keto, gluten-free or just curious, your plans follow the preferences you set.' },
    { emoji: '🧑‍⚕️', title: 'People with Dietary Needs', desc: 'Following a diet your clinician recommended, or avoiding allergens? Set your preferences once and every plan respects them.' },
    { emoji: '👩‍🍳', title: 'Home Cooks Who Love Trying New Things', desc: 'Bored of the same five recipes? Ask Chef Kora for something new, from Nigerian jollof to Ethiopian doro wat.' }
  ];

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      requestAnimationFrame(() => {
        setTimeout(() => document.querySelector('.hero-section')?.classList.add('hero-ready'), 60);
      });
    }
  }
}
