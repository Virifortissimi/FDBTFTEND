import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../../../core/services/seo.service';

interface HelpSection {
  title: string;
  items: { question: string; answer: string }[];
}

/** Turns a section title into an id for its anchor, for example "Account and billing" to "account-and-billing". */
function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

@Component({
  selector: 'app-help-center',
  imports: [RouterLink],
  templateUrl: './help-center.component.html',
  styleUrls: ['./help-center.component.css', './help-center.extras.css']
})
export class HelpCenterComponent implements OnInit {
  private readonly seoService = inject(SeoService);

  readonly sections: HelpSection[] = [
    {
      title: 'Getting started',
      items: [
        { question: 'How do I create an account?', answer: 'Choose "Sign up", enter your name, email and a password, then confirm your email using the link we send you. After that you can sign in.' },
        { question: 'What is the nutrition profile for?', answer: 'During setup we ask for your goal, activity level and dietary preferences. FoodBot uses them to work out daily calorie and macro targets and to tailor your meal plans. You can change them any time from your profile.' },
        { question: 'I did not get the verification email', answer: 'Check your spam folder first. If it is not there, try signing in: FoodBot will offer to send the email again.' }
      ]
    },
    {
      title: 'Meal planner',
      items: [
        { question: 'How do I get a meal plan?', answer: 'Open Meal Planner and choose to generate a plan. FoodBot builds a week of meals from your profile. How many plans you can generate each month depends on your plan.' },
        { question: 'Can I change a meal I do not like?', answer: 'Yes. Open the meal and edit or replace it. Manual editing is unlimited on every plan, including Free.' }
      ]
    },
    {
      title: 'Recipes and Chef Kora',
      items: [
        { question: 'What can I ask Chef Kora?', answer: 'Tell Chef Kora what ingredients you have or what you feel like eating and it will suggest matching recipes, substitutions and next steps. It is built around Nigerian and wider African dishes.' },
        { question: 'How do I save a recipe?', answer: 'Use the heart on any recipe to add it to your saved recipes. The number you can save depends on your plan.' }
      ]
    },
    {
      title: 'Shopping lists',
      items: [
        { question: 'How do I make a shopping list?', answer: 'Once you have a meal plan, open Shopping List and generate a list from it. Items are grouped by category so they are quick to find in the market or shop.' },
        { question: 'Can I add my own items?', answer: 'Yes. Add, edit or remove items and tick them off as you shop.' }
      ]
    },
    {
      title: 'Health tracking',
      items: [
        { question: 'How do I log a meal?', answer: 'Open Health Tracking, choose to log a meal, and enter what you ate. Your calories and macros for the day update straight away.' },
        { question: 'Can I track water and exercise too?', answer: 'Yes. Both are on the same page. Exercise can be logged by hand, and paid plans can connect Strava to import activities.' }
      ]
    },
    {
      title: 'Account and billing',
      items: [
        { question: 'How do I upgrade or change my plan?', answer: 'Open Pricing, pick a plan and a billing period, and pay securely through Paystack. Your new plan is active as soon as the payment is confirmed.' },
        { question: 'How do I cancel?', answer: 'Go to your profile and choose to cancel your subscription. You keep your paid features until the end of the period you have already paid for, then move to the Free plan. Your data is kept.' },
        { question: 'How do I delete my account?', answer: 'Go to your profile and choose to delete your account. You have 30 days to change your mind by signing in again; after that the account cannot be restored.' }
      ]
    },
    {
      title: 'Troubleshooting',
      items: [
        { question: 'I cannot sign in', answer: 'Check that your email is verified, then use "Forgot password" on the sign-in page to set a new password. If that does not help, contact us.' },
        { question: 'Chef Kora or the AI Coach is not responding', answer: 'This is usually a brief connection issue. Refresh the page and try again. If you have used up your messages for today, FoodBot will tell you when you can send more.' }
      ]
    }
  ];

  protected readonly query = signal('');
  /** The category picked in the side list. Null shows every category. */
  protected readonly category = signal<string | null>(null);

  protected readonly categories = this.sections.map(section => ({
    id: slugify(section.title),
    title: section.title,
    count: section.items.length
  }));

  protected readonly visibleSections = computed(() => {
    const words = this.query().trim().toLowerCase().split(/\s+/).filter(Boolean);
    const category = this.category();

    return this.sections
      .filter(section => !category || slugify(section.title) === category)
      .map(section => ({
        id: slugify(section.title),
        title: section.title,
        items: section.items.filter(item => {
          const text = `${item.question} ${item.answer} ${section.title}`.toLowerCase();
          return words.every(word => text.includes(word));
        })
      }))
      .filter(section => section.items.length > 0);
  });

  protected readonly resultCount = computed(() =>
    this.visibleSections().reduce((total, section) => total + section.items.length, 0));

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected clear(): void {
    this.query.set('');
    this.category.set(null);
  }

  ngOnInit(): void {
    this.seoService.setPageMeta({
      title: 'Help Center',
      description: 'Answers to common questions about FoodBot: accounts, meal plans, recipes, shopping lists, health tracking and billing.',
      url: '/help'
    });
  }
}
