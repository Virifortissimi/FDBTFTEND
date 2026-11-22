import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { SeoService } from './seo.service';

describe('SeoService', () => {
  let service: SeoService;
  let title: Title;
  let meta: Meta;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SeoService);
    title = TestBed.inject(Title);
    meta = TestBed.inject(Meta);
    doc = TestBed.inject(DOCUMENT);
  });

  const robots = () => meta.getTag('name="robots"')?.content;
  const canonical = () => doc.querySelector('link[rel="canonical"]')?.getAttribute('href');

  it('appends the brand once, and not at all when the title already has it', () => {
    service.setPageMeta({ title: 'Help Center', description: 'd', url: '/help' });
    expect(title.getTitle()).toBe('Help Center | FoodBot');

    service.setPageMeta({ title: 'About FoodBot', description: 'd', url: '/about' });
    expect(title.getTitle()).toBe('About FoodBot');
  });

  it('gives public pages their own title, canonical link and sharing tags', () => {
    service.applyRouteDefaults('/pricing?billing=annual');

    expect(title.getTitle()).toContain('Pricing');
    expect(canonical()).toBe('https://foodbot.ng/pricing');
    expect(robots()).toBe('index, follow');
    expect(meta.getTag('property="og:image"')?.content).toContain('https://foodbot.ng/');
    expect(meta.getTag('name="twitter:card"')?.content).toBe('summary_large_image');
  });

  it('keeps signed-in pages out of search results', () => {
    service.applyRouteDefaults('/dashboard');
    expect(title.getTitle()).toBe('Dashboard | FoodBot');
    expect(robots()).toBe('noindex, nofollow');

    service.applyRouteDefaults('/learn/courses/meal-prep-basics');
    expect(robots()).toBe('noindex, nofollow');
  });

  it('does not carry the noindex of a private page over to the next public page', () => {
    service.applyRouteDefaults('/profile');
    service.applyRouteDefaults('/about');

    expect(robots()).toBe('index, follow');
    expect(canonical()).toBe('https://foodbot.ng/about');
  });

  it('removes recipe structured data when leaving a recipe page', () => {
    const script = doc.createElement('script');
    script.id = 'recipe-jsonld';
    doc.head.appendChild(script);

    service.applyRouteDefaults('/recipes/jollof-rice');
    expect(doc.getElementById('recipe-jsonld')).not.toBeNull();

    service.applyRouteDefaults('/pricing');
    expect(doc.getElementById('recipe-jsonld')).toBeNull();
  });
});
