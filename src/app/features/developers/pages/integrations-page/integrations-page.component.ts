import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../../../core/services/seo.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ApiKeysPanelComponent } from '../../components/api-keys-panel/api-keys-panel.component';
import { API_DOCS_BASE_URL, API_ENVIRONMENTS } from '../../data/api-docs.data';

type Mode = 'test' | 'live';
type EmbedKind = 'calculator' | 'recipe';

/** The recipe shown in the recipe embed preview. */
const PREVIEW_RECIPE = 'carrot-cupcake';

/**
 * How to integrate with FoodBot: embeds for websites and the partner API for systems,
 * with the values to use in test and in production.
 */
@Component({
  selector: 'app-integrations-page',
  imports: [RouterLink, ApiKeysPanelComponent],
  templateUrl: './integrations-page.component.html'
})
export class IntegrationsPageComponent implements OnInit {
  private readonly seoService = inject(SeoService);
  private readonly toastService = inject(ToastService);
  private readonly sanitizer = inject(DomSanitizer);

  /** Where this site is running. In production this is https://foodbot.ng. */
  protected readonly siteOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://foodbot.ng';
  protected readonly apiBaseUrl = API_DOCS_BASE_URL;
  protected readonly environments = API_ENVIRONMENTS;

  protected readonly mode = signal<Mode>('test');
  protected readonly embedKind = signal<EmbedKind>('calculator');
  protected readonly environment = computed(() => this.environments[this.mode()]);

  /** The rows of the test and live comparison table. */
  protected readonly parameterRows = [
    { name: 'API address', test: this.apiBaseUrl, live: this.apiBaseUrl, note: 'The same for both. The key decides the environment.' },
    { name: 'API key prefix', test: this.environments.test.keyPrefix, live: this.environments.live.keyPrefix, note: 'Sent in the X-API-Key header.' },
    { name: 'Requests a minute', test: `${this.environments.test.requestsPerMinute}`, live: `${this.environments.live.requestsPerMinute}`, note: 'Per key.' },
    { name: 'Recipes returned', test: this.environments.test.recipes, live: this.environments.live.recipes, note: 'Search and detail follow the same rule.' },
    { name: 'Embed address', test: this.siteOrigin, live: this.siteOrigin, note: 'The same for both.' },
    { name: 'Embed mode', test: 'mode=test (shows a "Test mode" label)', live: 'Leave it out', note: 'So a test page is never mistaken for a live one.' },
    { name: 'Partner reference', test: 'ref=test', live: 'ref=your-name', note: 'Added to links back to FoodBot so sign-ups can be traced to you.' }
  ];

  protected readonly embedParameters = [
    { name: 'data-foodbot-embed', values: 'calculator, recipe', description: 'Which widget to show. Required.' },
    { name: 'data-recipe', values: 'A recipe slug, for example jollof-rice', description: 'Which recipe to show. Required for the recipe widget.' },
    { name: 'data-accent', values: 'A hex colour without the #, for example 087A35', description: 'Colours the button and highlights to match your site.' },
    { name: 'data-ref', values: 'Letters, numbers, dashes', description: 'Your partner reference, carried on links back to FoodBot.' },
    { name: 'data-mode', values: 'test', description: 'Shows a "Test mode" label. Leave it out in production.' }
  ];

  protected readonly apiEndpoints = [
    { method: 'GET', path: '/ping', description: 'Check a key and see its environment and limits.' },
    { method: 'GET', path: '/recipes', description: 'List recipes a page at a time.' },
    { method: 'GET', path: '/recipes/search?q=', description: 'Search recipes by name or ingredient.' },
    { method: 'GET', path: '/recipes/{slug}', description: 'One recipe with ingredients and method.' },
    { method: 'POST', path: '/nutrition/targets', description: 'Daily calories and macros from a person\'s details.' },
    { method: 'GET', path: '/glossary', description: 'Plain-English nutrition definitions.' }
  ];

  private readonly embedPath = computed(() =>
    this.embedKind() === 'calculator' ? '/embed/calculator' : `/embed/recipe/${PREVIEW_RECIPE}`);

  private readonly embedQuery = computed(() =>
    this.mode() === 'test' ? '?mode=test&ref=test' : '?ref=your-name');

  /** The live preview. The address is built only from fixed paths on this site. */
  protected readonly previewUrl = computed<SafeResourceUrl>(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(`${this.siteOrigin}${this.embedPath()}${this.embedQuery()}`));

  /** The recommended snippet: a placeholder element plus the loader script. */
  protected readonly scriptSnippet = computed(() => {
    const attributes = [
      `data-foodbot-embed="${this.embedKind()}"`,
      this.embedKind() === 'recipe' ? `data-recipe="${PREVIEW_RECIPE}"` : null,
      this.mode() === 'test' ? 'data-mode="test"' : null,
      `data-ref="${this.mode() === 'test' ? 'test' : 'your-name'}"`
    ].filter(Boolean).join(' ');

    return `<div ${attributes}></div>\n<script src="${this.siteOrigin}/embed.js" async></script>`;
  });

  /** The plain iframe, for sites that do not allow scripts. */
  protected readonly iframeSnippet = computed(() =>
    `<iframe src="${this.siteOrigin}${this.embedPath()}${this.embedQuery()}"\n  title="FoodBot ${this.embedKind() === 'calculator' ? 'calorie calculator' : 'recipe'}"\n  style="width:100%;max-width:520px;height:${this.embedKind() === 'calculator' ? 560 : 900}px;border:0"\n  loading="lazy"></iframe>`);

  protected readonly curlSnippet = computed(() =>
    `curl '${this.apiBaseUrl}/ping' \\\n  --header 'X-API-Key: ${this.environment().keyPrefix}your_key_here'`);

  protected readonly targetsSnippet = computed(() =>
    `curl --request POST '${this.apiBaseUrl}/nutrition/targets' \\\n  --header 'X-API-Key: ${this.environment().keyPrefix}your_key_here' \\\n  --header 'Content-Type: application/json' \\\n  --data '{"sex":"female","ageYears":28,"heightCm":165,"weightKg":60,"activityLevel":"light","goal":"maintain"}'`);

  ngOnInit(): void {
    this.seoService.setPageMeta({
      title: 'Integrations: Embeds and Partner API',
      description: 'Add the FoodBot calorie calculator or a recipe to your website, or use the partner API, with the settings for test and production.',
      url: '/integrations'
    });
  }

  /** Scrolls to the keys panel without changing the route. */
  protected scrollToKeys(event: Event): void {
    event.preventDefault();
    document.getElementById('keys')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected async copy(value: string, label: string): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      this.toastService.error('Copying is not available in this browser.');
      return;
    }

    await navigator.clipboard.writeText(value);
    this.toastService.success(`${label} copied.`);
  }
}
