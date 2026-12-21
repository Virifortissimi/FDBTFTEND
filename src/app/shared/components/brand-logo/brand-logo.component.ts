import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * FoodBot logo, inlined from the traced artwork in src/assets/brand/ so it costs no extra
 * request. Coordinates are rounded to whole units of the 472-unit tile and written as
 * relative commands to keep the initial bundle small.
 *
 * The tile is one even-odd path: the hat, leaf and ring are holes, so a white tile shape
 * sits underneath to keep them white on any background.
 *
 * variant="full": tile + "FoodBot" wordmark, exposed to assistive tech as "FoodBot".
 * variant="mark": the tile only, decorative (the caller shows the name).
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
    <svg
      class="brand-logo__svg"
      [attr.viewBox]="variant === 'full' ? '0 0 1741 472' : '0 0 472 472'"
      aria-hidden="true"
      focusable="false"
    >
      <path class="brand-logo__underlay" d="m112 1c-14 2-35 9-48 17c-22 13-40 34-51 56c-5 10-7 19-10 32l-2 10l0 120c0 131-1 123 6 145c11 37 41 69 78 82c23 9 29 9 162 9c121-1 115 0 136-7c36-12 64-38 79-73c4-11 7-20 9-35c2-13 2-19 2-122c0-73 0-111-1-115c-4-20-6-29-9-37c-13-34-39-60-72-73c-10-5-22-8-32-9c-9-1-238-1-247 0" />
      <path class="brand-logo__ink" fill-rule="evenodd" d="m112 1c-14 2-35 9-48 17c-22 13-40 34-51 56c-5 10-7 19-10 32l-2 10l0 120c0 131-1 123 6 145c11 37 41 69 78 82c23 9 29 9 162 9c121-1 115 0 136-7c36-12 64-38 79-73c4-11 7-20 9-35c2-13 2-19 2-122c0-73 0-111-1-115c-4-20-6-29-9-37c-13-34-39-60-72-73c-10-5-22-8-32-9c-9-1-238-1-247 0m101 78c-1 0-5 0-9 1c-12 2-29 8-42 13c-32 16-59 42-75 75c-11 23-16 45-16 72c0 26 5 48 17 72c16 33 43 59 77 75c18 8 36 12 61 15c8 0 9 0 13 4c16 15 46 17 79 7c22-7 37-16 50-30c21-22 31-47 31-77c0-14-1-22-2-22c-1 0-4 3-8 6c-7 6-16 12-25 15c-9 2-27 1-43-2c-29-7-46-4-66 9c-15 11-27 29-30 47c-1 6-1 6-5 7c-2 0-8 0-14 0c-8-1-12-1-17-3c-4-2-7-3-7-2c-1 0 6 7 11 9c16 9 48 10 88 3c5 0 9-1 10-1c1 2-20 8-36 11c-31 5-63 0-90-15c-14-7-21-13-33-24c-14-13-22-24-30-40c-12-25-16-43-15-71c1-13 1-18 3-26c8-27 17-45 33-64c54-62 149-66 209-10c23 21 40 52 44 83c4 20 2 47-4 65c-1 4-2 8-2 9c1 1 11-6 16-12c5-5 5-5 7-13c5-32 0-65-14-95c-20-42-56-72-99-85c-18-6-28-7-48-7c-10 0-18 0-19 1m-213 157c0 62 1 87 1 56c0-31 0-81 0-112c0-31-1-6-1 56m164-80c-20 5-33 14-37 25c-5 11 0 27 11 40c8 8 14 12 26 19l11 5l0 49l0 49l10 5c14 7 27 9 29 5c0-1 2-6 3-10c8-21 25-39 46-49c7-3 19-6 26-6c10 0 9 2 9-28c0-14 0-26 1-26c0 0 5 1 10 3c10 3 19 3 24 1c14-6 21-24 14-38c-6-11-15-15-33-15c-19 0-37 5-58 14c-6 3-10 4-9 4c2-3 13-10 22-14c4-3 7-5 7-5c0 0-4-2-9-5c-22-10-49-20-63-22c-10-2-32-2-40-1m50 103c-1 0-1 6-1 12c0 9 0 12 1 12c1-1 2-4 2-12c0-10-1-14-2-12m22 0c-1 1-1 5-1 13c0 9 1 11 2 11c1 0 2-2 2-11c0-12-1-15-3-13m23 1c-1 2-1 20 0 22c2 3 3 0 3-10c0-11 0-14-2-14c0 0-1 1-1 2" />
      @if (variant === 'full') {
        <path class="brand-logo__ink brand-logo__wordmark" fill-rule="evenodd" d="m1247 109c-1 0-1 17-1 37l0 37l-3-3c-4-3-13-9-22-13c-26-13-57-13-83 2c-14 8-29 24-37 41c-3 7-8 22-8 26c0 2 0 3-1 4c-1 0-1-1-1-2c0-4-4-17-7-25c-12-25-35-45-61-52c-45-12-91 8-112 51c-3 7-8 22-8 26c0 5-1 3-3-5c-8-41-44-72-87-75c-14-2-34 2-48 10c-26 13-43 34-51 63c-1 5-1 10-1 22c0 16 0 21 5 34c10 27 34 49 63 58c8 2 10 2 26 2c20 1 24 0 41-8c11-6 17-10 26-18c12-13 21-28 26-45c2-11 3-13 3-8c0 4 5 19 8 26c5 11 10 17 18 25c13 13 27 22 46 27c9 2 11 2 25 2c13-1 17-1 24-3c17-6 30-14 42-26c12-13 21-30 24-46c1-7 3-8 3-4c0 4 5 20 8 27c7 16 22 31 37 40c4 3 12 6 17 8c9 3 10 3 27 3c16 0 17 0 26-3c10-3 23-10 33-17l5-4l0 11l0 11l15 0l14 0l0-118l0-119l-14 0c-7 0-14 0-14 1m-683 120l0 116l15 0l15 0l0-51l1-50l53-1l54 0l0-13l0-13l-54 0l-54 0l0-39l1-38l57-1l57 0l0-13l0-13l-72 0l-73 0l0 116m728 0l0 116l51 0l51 0l8-3c21-8 38-24 44-43c2-6 3-9 3-20c0-15-3-23-10-34c-5-8-18-21-23-23l-3-1l5-6c6-7 12-19 14-27c2-8 2-22 0-30c-4-16-16-30-31-38c-14-7-17-7-66-7l-43 0l0 116m362-84l0 18l-10 0l-10 0l0 13l0 13l10 0l10 0l0 52c0 63 0 67 10 82c10 17 28 25 52 25c11 0 23-2 25-3c0-1 0-6-1-13l0-12l-5 1c-3 0-10 1-16 1c-11 0-12-1-17-3c-8-4-13-9-16-16l-2-5l-1-55l0-54l26 0l27 0l0-13l0-13l-26 0l-27 0l0-17l0-18l-14 0l-15 0l0 17m-332 30l0 35l22 0c12 0 24 0 28-1c17-3 27-12 30-28c4-19-8-36-29-40c-3-1-16-1-28-1l-23 0l0 35m213-17c-12 2-19 4-29 9c-27 13-45 35-53 64c-1 6-1 11-1 23c0 14 0 16 2 25c4 11 8 19 14 28c12 18 32 32 53 38c11 3 33 4 44 2c34-7 62-33 72-67c4-10 5-32 3-43c-5-32-27-59-57-72c-14-6-34-9-48-7m-737 27c-7 1-11 3-20 7c-16 9-27 22-33 41c-2 6-2 10-2 21c0 11 0 14 2 21c7 20 23 37 42 43c33 12 70-7 82-43c2-7 2-10 2-21c1-15-1-23-8-35c-4-9-16-21-24-26c-12-7-28-10-41-8m190 0c-24 4-46 23-54 49c-2 8-2 30 0 39c8 25 28 43 53 48c32 5 63-16 73-50c2-8 2-26 0-34c-3-14-11-28-21-36c-6-6-20-13-27-15c-7-1-18-2-24-1m187 0c-18 3-36 17-45 35c-5 10-7 17-8 29c-1 16 3 31 12 44c12 19 29 28 50 28c42 1 71-47 57-92c-6-17-18-31-33-39c-7-3-12-4-16-5c-8-1-9-1-17 0m362 0c-12 2-26 9-36 19c-8 8-13 17-17 28c-2 7-2 9-2 21c0 12 0 14 2 22c7 21 24 38 45 44c10 3 25 3 35 0c9-3 19-9 26-16c9-9 14-17 18-28c2-7 2-10 2-21c1-15-1-23-8-35c-4-9-16-21-24-26c-12-7-28-10-41-8m-215 91l0 41l25 0c14 0 29 0 34-1c20-2 34-15 36-34c3-19-7-36-25-43l-7-2l-32-1l-31 0l0 40" />
      }
    </svg>
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      font-size: var(--brand-logo-size, 1.25rem);
      line-height: 1;
    }
    .brand-logo__svg {
      display: block;
      height: 1.4em;
      width: auto;
      aspect-ratio: 1741 / 472;
      flex-shrink: 0;
    }
    :host(.brand-logo--mark) .brand-logo__svg {
      width: 100%;
      height: 100%;
      aspect-ratio: 1;
    }
    .brand-logo__ink { fill: var(--accent); }
    .brand-logo__underlay { fill: var(--on-accent); }
  `],
})
export class BrandLogoComponent {
  @Input() variant: 'full' | 'mark' = 'full';
}
