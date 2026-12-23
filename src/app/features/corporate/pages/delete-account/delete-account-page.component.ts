import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../../../core/services/seo.service';

/** The address account deletion requests go to when someone cannot use the app. */
export const ACCOUNT_DELETION_EMAIL = 'support@foodbot.ng';

/**
 * How to delete a FoodBot account and what happens to the data. Linked from Google Play's
 * data safety section, so it must work for people who no longer have the app.
 */
@Component({
  selector: 'app-delete-account-page',
  imports: [RouterLink],
  template: `
    <section class="page">
      <div class="page__inner page__inner--narrow">
        <h1 class="type-display">Delete your FoodBot account</h1>
        <p class="type-body page__lede">
          You can delete your account and the data stored with it at any time, from the app or by email.
        </p>

        <h2 class="type-heading page__section-title">In the FoodBot app</h2>
        <ol class="page__list steps">
          <li>Open FoodBot and sign in.</li>
          <li>Tap your profile picture, top right.</li>
          <li>Scroll down and tap <strong>Delete account</strong>, then confirm.</li>
        </ol>
        <p class="type-body after-list">
          If you have a paid plan, it stops renewing before the account is closed, so you are not charged again.
        </p>

        <h2 class="type-heading page__section-title">Without the app</h2>
        <p class="type-body">
          Email <a [href]="mailto">{{ email }}</a> from the address you signed up with, with the subject
          <strong>Delete my account</strong>. We confirm by replying to that address, then delete the account
          within 7 days.
        </p>

        <h2 class="type-heading page__section-title">What happens to your data</h2>
        <ul class="page__list">
          <li><strong>Straight away:</strong> you are signed out everywhere and the account is closed.</li>
          <li>
            <strong>For 30 days:</strong> you can change your mind by signing in again, which restores the account
            as it was.
          </li>
          <li>
            <strong>After 30 days:</strong> the account and everything stored with it are permanently deleted: your
            profile, goals, meal plans, shopping lists, pantry, food, water and exercise logs, photo meal estimates, saved
            recipes, chats and connected apps such as Strava. This cannot be undone.
          </li>
          <li>
            Payment records held by our payment provider, Paystack, are kept for as long as the law requires.
            They do not include your meal or health data.
          </li>
        </ul>

        <p class="type-body" style="margin-top: 2rem;">
          Read more in our <a routerLink="/privacy-policy">privacy policy</a>, or
          <a routerLink="/contact">contact us</a> with any questions.
        </p>
      </div>
    </section>
  `,
  styles: [`
    .steps { list-style: decimal; padding-left: 1.25rem; }
    .steps li { padding-left: 0.25rem; }
    .after-list { margin-top: 1rem; }
  `]
})
export class DeleteAccountPageComponent implements OnInit {
  private readonly seo = inject(SeoService);

  protected readonly email = ACCOUNT_DELETION_EMAIL;
  protected readonly mailto = `mailto:${ACCOUNT_DELETION_EMAIL}?subject=${encodeURIComponent('Delete my account')}`;

  ngOnInit(): void {
    this.seo.setPageMeta({
      title: 'Delete your account',
      description: 'How to delete your FoodBot account and the data stored with it, in the app or by email, and what happens to your data.',
      url: '/delete-account'
    });
  }
}
