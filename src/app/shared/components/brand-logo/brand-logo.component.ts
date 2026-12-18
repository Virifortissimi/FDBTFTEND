import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * FoodBot wordmark drawn in code so it follows the design tokens
 * (sage mark, ink text) in both light and dark mode.
 *
 * variant="full": mark + "FoodBot" text, exposed to assistive tech as "FoodBot".
 * variant="mark": the square mark only, decorative (the caller shows the name).
 */
@Component({
  selector: 'app-brand-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'brand-logo',
    '[class.brand-logo--mark]': "variant === 'mark'",
    '[attr.role]': "variant === 'full' ? 'img' : null",
    '[attr.aria-label]': "variant === 'full' ? 'FoodBot' : null",
    '[attr.aria-hidden]': "variant === 'mark' ? 'true' : null",
  },
  template: `
    <svg class="brand-logo__mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="6" class="brand-logo__tile" />
      <g class="brand-logo__glyph">
        <circle cx="11" cy="13.5" r="4.5" />
        <circle cx="16" cy="11" r="5" />
        <circle cx="21" cy="13.5" r="4.5" />
        <rect x="10.5" y="14" width="11" height="7.5" />
        <rect x="10.5" y="22.75" width="11" height="2.75" rx="1" />
      </g>
    </svg>
    @if (variant === 'full') {
      <span class="brand-logo__text" aria-hidden="true">FoodBot</span>
    }
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.5em;
      font-family: var(--font-display);
      font-size: var(--brand-logo-size, 1.25rem);
      font-weight: 700;
      line-height: 1;
      letter-spacing: -0.01em;
      color: var(--ink-primary);
      white-space: nowrap;
    }
    .brand-logo__mark {
      display: block;
      width: 1.4em;
      height: 1.4em;
      flex-shrink: 0;
    }
    :host(.brand-logo--mark) .brand-logo__mark {
      width: 100%;
      height: 100%;
    }
    .brand-logo__tile { fill: var(--accent); }
    .brand-logo__glyph { fill: var(--on-accent); }
  `],
})
export class BrandLogoComponent {
  @Input() variant: 'full' | 'mark' = 'full';
}
