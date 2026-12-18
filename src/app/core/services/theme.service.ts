import { Injectable, signal, Inject, PLATFORM_ID, DestroyRef, inject } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';

export type Theme = 'light' | 'dark';

/** Legacy key from when the app forced light mode; cleared so it can't pin the theme. */
const LEGACY_THEME_KEY = 'fb-theme-preference';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Follows the operating system's light/dark setting.
 *
 * index.html sets the `dark` class before Angular starts (no flash); this service keeps
 * it in step when the system setting changes while the app is open. Embed routes stay
 * light because they render inside other people's pages.
 */
@Injectable({
    providedIn: 'root'
})
export class ThemeService {
    readonly theme = signal<Theme>('light');

    private readonly destroyRef = inject(DestroyRef);
    private readonly document = inject(DOCUMENT);
    private started = false;

    constructor(@Inject(PLATFORM_ID) private platformId: object) {}

    /** Starts following the system setting. Safe to call more than once. */
    init(): void {
        if (this.started || !isPlatformBrowser(this.platformId)) {
            return;
        }
        this.started = true;

        try {
            localStorage.removeItem(LEGACY_THEME_KEY);
        } catch {
            // Storage can be blocked (private mode, embeds); the theme does not depend on it.
        }

        const query = window.matchMedia?.(DARK_QUERY);
        this.apply(query?.matches ? 'dark' : 'light');

        if (query) {
            const onChange = (event: MediaQueryListEvent) => this.apply(event.matches ? 'dark' : 'light');
            query.addEventListener('change', onChange);
            this.destroyRef.onDestroy(() => query.removeEventListener('change', onChange));
        }
    }

    private apply(systemTheme: Theme): void {
        const isEmbed = this.document.location?.pathname.startsWith('/embed') ?? false;
        const theme: Theme = isEmbed ? 'light' : systemTheme;
        this.theme.set(theme);
        this.document.documentElement.classList.toggle('dark', theme === 'dark');
        this.document.documentElement.style.colorScheme = theme;
    }
}
