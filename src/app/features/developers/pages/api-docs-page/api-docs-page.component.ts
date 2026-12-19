import { Component, DestroyRef, ElementRef, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SeoService } from '../../../../core/services/seo.service';
import { CodePanelComponent, CodePanelSample } from '../../components/code-panel/code-panel.component';
import {
    API_DOCS_AUTH_STEPS,
    API_DOCS_BASE_URL,
    API_DOCS_ERRORS,
    API_DOCS_ERROR_EXAMPLES,
    API_DOCS_HIGHLIGHTS,
    API_DOCS_RATE_LIMIT_HEADERS,
    API_DOCS_SECTIONS,
    API_ENVIRONMENTS,
    ApiDocEndpoint,
    ApiDocSection
} from '../../data/api-docs.data';

interface NavLink {
    id: string;
    label: string;
}

/** The guide sections at the top of the page, before the endpoint reference. */
const GUIDE_LINKS: NavLink[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'authentication', label: 'Authentication' },
    { id: 'environments', label: 'Base URL and keys' },
    { id: 'rate-limits', label: 'Rate limits' },
    { id: 'errors', label: 'Errors' }
];

/**
 * The partner API reference: a sticky contents list with endpoint search and scroll-spy,
 * the reference in the middle and the code for each part on the right.
 */
@Component({
    selector: 'app-api-docs-page',
    imports: [RouterLink, CodePanelComponent],
    templateUrl: './api-docs-page.component.html',
    styleUrls: ['./api-docs-page.component.css', './api-docs-page.reference.css', './api-docs-page.endpoint.css', './api-docs-page.mobile.css']
})
export class ApiDocsPageComponent implements OnInit {
    private readonly seoService = inject(SeoService);
    private readonly router = inject(Router);
    private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
    private readonly destroyRef = inject(DestroyRef);

    protected readonly baseUrl = API_DOCS_BASE_URL;
    protected readonly highlights = API_DOCS_HIGHLIGHTS;
    protected readonly authSteps = API_DOCS_AUTH_STEPS;
    protected readonly sections = API_DOCS_SECTIONS;
    protected readonly errorRows = API_DOCS_ERRORS;
    protected readonly errorExamples = API_DOCS_ERROR_EXAMPLES;
    protected readonly rateLimitHeaders = API_DOCS_RATE_LIMIT_HEADERS;
    protected readonly environments = [API_ENVIRONMENTS.test, API_ENVIRONMENTS.live];
    protected readonly guideLinks = GUIDE_LINKS;

    protected readonly baseUrlSample: CodePanelSample[] = [{ label: 'Base URL', language: 'text', code: this.baseUrl }];
    protected readonly envelopeSample: CodePanelSample[] = [{
        label: 'JSON',
        language: 'json',
        code: `{\n  "success": true,\n  "data": { },\n  "meta": { }\n}`
    }];
    protected readonly headerSample: CodePanelSample[] = [{ label: 'HTTP', language: 'http', code: 'X-API-Key: fb_test_your_key_here' }];
    protected readonly pingSamples = API_DOCS_SECTIONS[0].endpoints[0].samples;
    protected readonly rateLimitSample: CodePanelSample[] = [{
        label: 'HTTP',
        language: 'http',
        code: 'HTTP/1.1 429 Too Many Requests\nX-RateLimit-Limit: 60\nX-RateLimit-Remaining: 0\nRetry-After: 42'
    }];

    /** The language picked for request samples. One choice applies to every endpoint. */
    protected readonly language = signal('cURL');
    protected readonly query = signal('');
    protected readonly activeId = signal('overview');
    protected readonly navOpen = signal(false);

    protected readonly filteredSections = computed(() => {
        const query = this.query().trim().toLowerCase();
        if (!query) {
            return this.sections;
        }

        return this.sections
            .map(section => ({
                ...section,
                endpoints: section.endpoints.filter(endpoint =>
                    [endpoint.title, endpoint.method, endpoint.path, endpoint.summary, section.title]
                        .some(value => value.toLowerCase().includes(query)))
            }))
            .filter(section => section.endpoints.length > 0);
    });

    protected readonly activeLabel = computed(() => {
        const id = this.activeId();
        const guide = this.guideLinks.find(link => link.id === id);
        if (guide) {
            return guide.label;
        }
        for (const section of this.sections) {
            if (section.id === id) {
                return section.title;
            }
            const endpoint = section.endpoints.find(item => item.id === id);
            if (endpoint) {
                return endpoint.title;
            }
        }
        return 'Overview';
    });

    constructor() {
        // afterNextRender must be registered while the component is being created.
        afterNextRender(() => {
            void this.scrollToCurrentFragment(false);
            this.startScrollSpy();
        });
    }

    ngOnInit(): void {
        this.seoService.setPageMeta({
            title: 'Partner API Reference',
            description: 'Reference for the FoodBot partner API: recipes, glossary and nutrition targets, with test and live keys.',
            url: '/api-docs'
        });
    }

    protected trackSection(_index: number, section: ApiDocSection): string {
        return section.id;
    }

    /** Built once so the code panels are not re-highlighted on every change check. */
    protected readonly responseSamples: Record<string, CodePanelSample[]> = Object.fromEntries(
        this.sections.flatMap(section => section.endpoints)
            .map((endpoint: ApiDocEndpoint) => [endpoint.id, [{ label: 'JSON', language: 'json', code: endpoint.responseExample }]])
    );

    protected pathParts(path: string): { base: string; query: string } {
        const [base, query] = path.split('?');
        return { base, query: query ? `?${query}` : '' };
    }

    protected onSearch(event: Event): void {
        this.query.set((event.target as HTMLInputElement).value);
    }

    protected onNavKeydown(event: KeyboardEvent): void {
        if (event.key === 'Escape' && this.navOpen()) {
            this.navOpen.set(false);
            this.host.nativeElement.querySelector<HTMLButtonElement>('.ad-mobilebar__toggle')?.focus();
        }
    }

    protected async goToSection(sectionId: string, event?: Event): Promise<void> {
        event?.preventDefault();
        this.navOpen.set(false);
        this.activeId.set(sectionId);

        await this.router.navigate(['/api-docs'], { fragment: sectionId, replaceUrl: true });
        await this.scrollToCurrentFragment(true);
    }

    private async scrollToCurrentFragment(smooth: boolean): Promise<void> {
        if (typeof document === 'undefined') {
            return;
        }

        await new Promise(resolve => requestAnimationFrame(resolve));

        const fragment = this.router.parseUrl(this.router.url).fragment;
        if (!fragment) {
            return;
        }

        const target = document.getElementById(fragment);
        target?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
        if (target) {
            this.activeId.set(fragment);
        }
    }

    /** Highlights the contents entry for the part of the page being read. */
    private startScrollSpy(): void {
        if (typeof window === 'undefined') {
            return;
        }

        let frame = 0;
        const update = () => {
            frame = 0;
            const targets = this.host.nativeElement.querySelectorAll<HTMLElement>('[data-spy]');
            const line = Math.min(window.innerHeight * 0.3, 200);
            let current = targets[0]?.id ?? 'overview';
            for (const target of Array.from(targets)) {
                if (target.getBoundingClientRect().top - line <= 0) {
                    current = target.id;
                } else {
                    break;
                }
            }
            if (current !== this.activeId()) {
                this.activeId.set(current);
            }
        };
        const onScroll = () => {
            if (!frame) {
                frame = requestAnimationFrame(update);
            }
        };

        // Capture, so it also works when the logged-in shell scrolls an inner container.
        document.addEventListener('scroll', onScroll, { passive: true, capture: true });
        update();
        this.destroyRef.onDestroy(() => {
            document.removeEventListener('scroll', onScroll, { capture: true });
            if (frame) {
                cancelAnimationFrame(frame);
            }
        });
    }
}
