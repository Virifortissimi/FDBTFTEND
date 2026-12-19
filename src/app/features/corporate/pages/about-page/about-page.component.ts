import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'app-about-page',
    imports: [RouterLink],
    template: `
    <section class="page">
      <div class="page__inner page__inner--narrow">
        <h1 class="type-display">About FoodBot</h1>
        <p class="type-body page__lede">
          FoodBot makes planning meals, cooking and tracking nutrition simpler for people who eat Nigerian and
          African food. Plan the week, shop from one list, cook from the recipes and see how each day adds up.
        </p>

        <img class="page-photo" src="assets/images/photos/friends-sharing-meal-1200.webp"
          srcset="assets/images/photos/friends-sharing-meal-600.webp 600w, assets/images/photos/friends-sharing-meal-1200.webp 1200w"
          sizes="(min-width: 800px) 736px, 100vw"
          alt="Four friends laughing and eating together around a low table" width="1200" height="800"
          decoding="async">

        <h2 class="type-heading page__section-title">How we build it</h2>
        <ul class="page__list">
          <li><strong>Real food.</strong> We start from local dishes, local markets and real budgets.</li>
          <li><strong>One connected flow.</strong> The plan leads to the shopping list, the list to cooking, and cooking to tracking.</li>
          <li><strong>Plain guidance.</strong> Sound nutrition advice in everyday language, without judgement.</li>
          <li><strong>Open to partners.</strong> Coaches, clinics and other apps can use FoodBot through our <a routerLink="/integrations">integrations</a>.</li>
        </ul>

        <h2 class="type-heading page__section-title">Who we are</h2>
        <p class="type-body">
          FoodBot is built by <a href="https://scalefort.africa" target="_blank" rel="noreferrer">Scalefort</a>,
          which makes practical digital tools for African and global users.
        </p>

        <div class="flex flex-wrap gap-3" style="margin-top: 2rem;">
          <a routerLink="/contact" class="btn-green">Contact us</a>
          <a routerLink="/auth/register" class="btn-outline">Create a free account</a>
        </div>
      </div>
    </section>
  `
})
export class AboutPageComponent { }
