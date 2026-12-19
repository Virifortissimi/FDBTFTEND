import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GlossaryService, GlossaryTerm } from '../../../../core/services/glossary.service';
import { SeoService } from '../../../../core/services/seo.service';

@Component({
    selector: 'app-glossary-page',
    imports: [CommonModule],
    template: `
    <section class="page">
      <div class="page__inner">
        <header class="page__header">
          <h1 class="type-display">Nutrition glossary</h1>
          <p class="type-body page__lede">Plain-English definitions of the nutrition terms you will see in FoodBot.</p>
        </header>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <article *ngFor="let term of glossaryService.terms()" class="card" style="display: flex; flex-direction: column; gap: 0.75rem;">
            <h2 class="type-title">{{ term.term }}</h2>
            <p class="type-body-s" style="flex-grow: 1;">{{ term.definition }}</p>
            <p class="type-body-s"><strong style="color: var(--ink-primary);">Why it matters.</strong> {{ term.whyItMatters }}</p>
            <p class="type-body-s" style="padding: 0.75rem; border-radius: var(--radius); background: var(--accent-tint); color: var(--ink-primary);">
              <strong>Tip.</strong> {{ term.foodBotTip }}
            </p>
          </article>
        </div>

        <div *ngIf="glossaryService.terms().length === 0" class="card" style="text-align: center; padding: 3rem;">
          <p class="type-body">Loading the glossary...</p>
        </div>
      </div>
    </section>
  `
})
export class GlossaryPageComponent implements OnInit {
  private seoService = inject(SeoService);
  constructor(public glossaryService: GlossaryService) { }

  ngOnInit() {
    this.seoService.setPageMeta({
      title: 'Nutrition Glossary',
      description: 'Plain-English definitions of common nutrition terms, why they matter and how to use them when you plan Nigerian meals.',
      url: '/learn'
    });
    this.glossaryService.fetchTerms();
  }
}
