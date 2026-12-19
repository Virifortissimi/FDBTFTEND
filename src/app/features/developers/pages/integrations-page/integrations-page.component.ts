import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../../../core/services/seo.service';
import { ApiKeysPanelComponent } from '../../components/api-keys-panel/api-keys-panel.component';
import { CodePanelComponent, CodePanelSample } from '../../components/code-panel/code-panel.component';
import { API_DOCS_BASE_URL, API_DOCS_SECTIONS, API_ENVIRONMENTS } from '../../data/api-docs.data';

type Mode = 'test' | 'live';
type EmbedKind = 'calculator' | 'recipe';

/** What an integration card does when its button is pressed. */
type OptionAction =
  | { kind: 'embed'; embed: EmbedKind }
  | { kind: 'scroll'; target: string }
  | { kind: 'route'; link: string; fragment?: string }
  | { kind: 'download'; href: string };

interface IntegrationOption {
  id: string;
  title: string;
  description: string;
  status: 'Available' | 'Paid plans';
  needs: string;
  cta: string;
  icon: 'calculator' | 'recipe' | 'api' | 'docs' | 'postman' | 'activity';
  action: OptionAction;
}

/** The recipe shown in the recipe embed preview. */
const PREVIEW_RECIPE = 'carrot-cupcake';

const POSTMAN_COLLECTION = 'assets/downloads/FoodBot-Partner-API.postman_collection.json';

/**
 * How to integrate with FoodBot: embeds for websites and the partner API for systems,
 * with the values to use in test and in production.
 */
@Component({
  selector: 'app-integrations-page',
  imports: [RouterLink, ApiKeysPanelComponent, CodePanelComponent],
  templateUrl: './integrations-page.component.html',
  styleUrls: ['./integrations-page.component.css', './integrations-page.sections.css']
})
export class IntegrationsPageComponent implements OnInit {
  private readonly seoService = inject(SeoService);
  private readonly sanitizer = inject(DomSanitizer);

  /** Where this site is running. In production this is https://foodbot.ng. */
  protected readonly siteOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://foodbot.ng';
  protected readonly apiBaseUrl = API_DOCS_BASE_URL;
  protected readonly environments = API_ENVIRONMENTS;
  protected readonly postmanCollection = POSTMAN_COLLECTION;

  protected readonly mode = signal<Mode>('test');
  protected readonly embedKind = signal<EmbedKind>('calculator');
  protected readonly environment = computed(() => this.environments[this.mode()]);

  /** Only things that exist today: the two widgets, the partner API and its tools, and Strava for members. */
  protected readonly options: IntegrationOption[] = [
    {
      id: 'calculator', icon: 'calculator', title: 'Calorie calculator widget',
      description: 'Visitors work out their daily calories and macros on your site. It runs in their browser and sends nothing.',
      status: 'Available', needs: 'No key needed', cta: 'Get the embed code',
      action: { kind: 'embed', embed: 'calculator' }
    },
    {
      id: 'recipe', icon: 'recipe', title: 'Recipe card widget',
      description: 'Show any FoodBot recipe with ingredients and method, linked back to the full recipe.',
      status: 'Available', needs: 'No key needed', cta: 'Get the embed code',
      action: { kind: 'embed', embed: 'recipe' }
    },
    {
      id: 'api', icon: 'api', title: 'Partner API',
      description: 'Read recipes and the glossary and calculate nutrition targets from your own servers.',
      status: 'Available', needs: 'API key, create it yourself', cta: 'Get a test key',
      action: { kind: 'scroll', target: 'keys' }
    },
    {
      id: 'reference', icon: 'docs', title: 'API reference',
      description: 'Every endpoint with its parameters, example requests and responses, and errors.',
      status: 'Available', needs: 'Free to read', cta: 'Read the reference',
      action: { kind: 'route', link: '/api-docs' }
    },
    {
      id: 'postman', icon: 'postman', title: 'Postman collection',
      description: 'Every partner endpoint, ready to run. Set the apiKey variable to your key.',
      status: 'Available', needs: 'API key', cta: 'Download collection',
      action: { kind: 'download', href: POSTMAN_COLLECTION }
    },
    {
      id: 'strava', icon: 'activity', title: 'Strava',
      description: 'For FoodBot members: connect Strava in Health tracking to import runs, rides and other activities.',
      status: 'Paid plans', needs: 'FoodBot account', cta: 'Open health tracking',
      action: { kind: 'route', link: '/nutrition' }
    }
  ];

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
    { name: 'data-accent', values: 'A hex colour without the #, for example 3F6B4F', description: 'Colours the button and highlights to match your site.' },
    { name: 'data-ref', values: 'Letters, numbers, dashes', description: 'Your partner reference, carried on links back to FoodBot.' },
    { name: 'data-mode', values: 'test', description: 'Shows a "Test mode" label. Leave it out in production.' }
  ];

  /** The endpoint list, linked to each endpoint in the reference. */
  protected readonly apiEndpoints = API_DOCS_SECTIONS.flatMap(section => section.endpoints).map(endpoint => ({
    id: endpoint.id,
    method: endpoint.method,
    path: endpoint.id === 'recipes-detail' ? '/recipes/{slug}' : endpoint.path.split('?')[0],
    description: endpoint.summary
  }));

  private readonly embedPath = computed(() =>
    this.embedKind() === 'calculator' ? '/embed/calculator' : `/embed/recipe/${PREVIEW_RECIPE}`);

  private readonly embedQuery = computed(() =>
    this.mode() === 'test' ? '?mode=test&ref=test' : '?ref=your-name');

  /** The live preview. The address is built only from fixed paths on this site. */
  protected readonly previewUrl = computed<SafeResourceUrl>(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(`${this.siteOrigin}${this.embedPath()}${this.embedQuery()}`));

  /** The recommended snippet: a placeholder element plus the loader script. */
  protected readonly scriptSnippet = computed<CodePanelSample[]>(() => {
    const attributes = [
      `data-foodbot-embed="${this.embedKind()}"`,
      this.embedKind() === 'recipe' ? `data-recipe="${PREVIEW_RECIPE}"` : null,
      this.mode() === 'test' ? 'data-mode="test"' : null,
      `data-ref="${this.mode() === 'test' ? 'test' : 'your-name'}"`
    ].filter(Boolean).join(' ');

    return [{ label: 'HTML', language: 'html', code: `<div ${attributes}></div>\n<script src="${this.siteOrigin}/embed.js" async></script>` }];
  });

  /** The plain iframe, for sites that do not allow scripts. */
  protected readonly iframeSnippet = computed<CodePanelSample[]>(() => [{
    label: 'HTML',
    language: 'html',
    code: `<iframe src="${this.siteOrigin}${this.embedPath()}${this.embedQuery()}"\n  title="FoodBot ${this.embedKind() === 'calculator' ? 'calorie calculator' : 'recipe'}"\n  style="width:100%;max-width:520px;height:${this.embedKind() === 'calculator' ? 560 : 900}px;border:0"\n  loading="lazy"></iframe>`
  }]);

  protected readonly headerSnippet = computed<CodePanelSample[]>(() => [{
    label: 'HTTP', language: 'http', code: `X-API-Key: ${this.environment().keyPrefix}your_key_here`
  }]);

  protected readonly curlSnippet = computed<CodePanelSample[]>(() => [{
    label: 'cURL',
    language: 'bash',
    code: `curl '${this.apiBaseUrl}/ping' \\\n  --header 'X-API-Key: ${this.environment().keyPrefix}your_key_here'`
  }]);

  protected readonly targetsSnippet = computed<CodePanelSample[]>(() => [{
    label: 'cURL',
    language: 'bash',
    code: `curl --request POST '${this.apiBaseUrl}/nutrition/targets' \\\n  --header 'X-API-Key: ${this.environment().keyPrefix}your_key_here' \\\n  --header 'Content-Type: application/json' \\\n  --data '{"sex":"female","ageYears":28,"heightCm":165,"weightKg":60,"activityLevel":"light","goal":"maintain"}'`
  }]);

  ngOnInit(): void {
    this.seoService.setPageMeta({
      title: 'Integrations: Embeds and Partner API',
      description: 'Add the FoodBot calorie calculator or a recipe to your website, or use the partner API, with the settings for test and production.',
      url: '/integrations'
    });
  }

  /** Handles the in-page card buttons. Route and download cards are plain links. */
  protected runOption(option: IntegrationOption, event: Event): void {
    if (option.action.kind === 'embed') {
      event.preventDefault();
      this.embedKind.set(option.action.embed);
      this.scrollTo('embeds');
    } else if (option.action.kind === 'scroll') {
      event.preventDefault();
      this.scrollTo(option.action.target);
    }
  }

  /** Scrolls to a part of the page without changing the route. */
  protected scrollTo(id: string, event?: Event): void {
    event?.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
