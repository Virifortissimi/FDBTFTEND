import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrandLogoComponent } from './brand-logo.component';

describe('BrandLogoComponent', () => {
  let fixture: ComponentFixture<BrandLogoComponent>;
  let host: HTMLElement;

  function render(variant: 'full' | 'mark'): void {
    fixture = TestBed.createComponent(BrandLogoComponent);
    fixture.componentRef.setInput('variant', variant);
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [BrandLogoComponent] });
  });

  it('draws the full logo as one labelled image with the wordmark path', () => {
    render('full');

    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('FoodBot');
    expect(host.hasAttribute('aria-hidden')).toBeFalse();
    const svg = host.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 1741 472');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('.brand-logo__wordmark')).not.toBeNull();
    expect(host.textContent!.trim()).toBe('');
  });

  it('draws only the tile for the decorative mark', () => {
    render('mark');

    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(host.hasAttribute('role')).toBeFalse();
    expect(host.hasAttribute('aria-label')).toBeFalse();
    expect(host.classList).toContain('brand-logo--mark');
    expect(host.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 472 472');
    expect(host.querySelector('.brand-logo__wordmark')).toBeNull();
    expect(host.querySelectorAll('path').length).toBe(2);
  });
});
