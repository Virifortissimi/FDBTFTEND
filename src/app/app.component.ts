import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, computed, effect, Inject, PLATFORM_ID, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { NavbarComponent } from './core/components/navbar/navbar.component';
import { FooterComponent } from './core/components/footer/footer.component';
import { ToastContainerComponent } from './shared/components/toast-container/toast-container.component';
import { AuthService } from './core/services/auth.service';
import { ToastService } from './core/services/toast.service';
import { UserService } from './core/services/user.service';
import { environment } from '../environments/environment';
import { SeoService } from './core/services/seo.service';
import { isPrivatePath } from './core/navigation';
import { AppShellComponent } from './core/components/app-shell/app-shell.component';

import { BrandLogoComponent } from './shared/components/brand-logo/brand-logo.component';
import { CoachModalComponent } from './core/components/coach-modal/coach-modal.component';
@Component({
    selector: 'app-root',
    imports: [CommonModule, RouterOutlet, AppShellComponent, NavbarComponent, FooterComponent, ToastContainerComponent, BrandLogoComponent, CoachModalComponent],
    templateUrl: './app.component.html',
    styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'FoodbotUI';
  protected readonly coachButtonLabel = 'Ask the AI coach';
  protected readonly aiCoachEnabled = environment.aiCoach.enabled;
  protected readonly coachActionLoading = signal(false);
  protected readonly coachModalOpen = signal(false);
  protected readonly currentUrl = signal('/');
  protected readonly authResolved = computed(() => this.authService.initialized());
  protected readonly routeLooksAuthenticated = computed(() => isPrivatePath(this.currentUrl()));
  protected readonly showWorkspaceLoader = computed(() =>
    !this.authResolved() && (this.authService.sessionHint() || this.routeLooksAuthenticated())
  );
  /** True on /embed pages, which partners place inside an iframe. */
  protected readonly isEmbed = computed(() => this.currentUrl().startsWith('/embed/'));

  /** True when a normal page has been put inside another site's frame (clickjacking protection). */
  protected readonly blockedFrame = computed(() => this.framedByAnotherSite && !this.isEmbed());
  protected readonly selfUrl = isPlatformBrowserGlobal() ? window.location.href : 'https://foodbot.ng';
  private readonly framedByAnotherSite = isFramedByAnotherSite();

  protected readonly showPublicChrome = computed(() =>
    this.authResolved() && !this.authService.user()
  );
  protected readonly showAppSidebar = computed(() => {
    if (!this.authResolved() || !this.authService.user()) {
      return false;
    }

    const route = this.currentUrl();
    return !route.startsWith('/auth') && !route.startsWith('/onboarding');
  });
  protected readonly showCoachButton = computed(() => {
    const route = this.currentUrl();
    return !route.startsWith('/auth');
  });

  constructor(
    private router: Router,
    private authService: AuthService,
    private userService: UserService,
    private toastService: ToastService,
    private seoService: SeoService,
    @Inject(PLATFORM_ID) private platformId: object
  ) {
    // Use the address bar on first load so embeds never flash the full site while the router starts.
    this.currentUrl.set(isPlatformBrowser(this.platformId) ? window.location.pathname + window.location.search : this.router.url);

    if (this.authService.user() && !this.userService.profile()) {
      this.userService.getProfile().subscribe();
    }

    if (isPlatformBrowser(this.platformId)) {
      effect(() => {
        if (this.authService.user()) {
          this.userService.syncTimeZone();
        }
      });
    }

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => {
        this.currentUrl.set(event.urlAfterRedirects);
        this.seoService.applyRouteDefaults(event.urlAfterRedirects);
        this.scrollToTop();
      });
  }

  private scrollToTop(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
  }

  async onCoachButtonClick(): Promise<void> {
    if (this.coachActionLoading()) {
      return;
    }

    this.coachActionLoading.set(true);

    try {
      if (!this.aiCoachEnabled) {
        this.openWhatsapp();
        return;
      }

      const token = await this.authService.ensureValidToken();
      if (!token) {
        this.toastService.info('Sign in to continue with the AI Coach.');
        await this.router.navigate(['/auth/login'], {
          queryParams: { redirect: this.currentUrl() || '/' }
        });
        return;
      }

      const profile = this.userService.profile() ?? await this.loadProfile();
      const tier = (profile?.subscriptionTier || 'Free').trim().toLowerCase();

      if (tier === 'free') {
        this.toastService.info('AI Coach is available on paid plans. Upgrade to continue.', 6000);
        await this.router.navigate(['/pricing']);
        return;
      }

      this.openCoachModal();
    } finally {
      this.coachActionLoading.set(false);
    }
  }

  protected closeCoachModal(): void {
    this.coachModalOpen.set(false);
  }

  private async loadProfile() {
    try {
      const res = await firstValueFrom(this.userService.getProfile());
      return res?.success ? res.data : null;
    } catch {
      this.toastService.error('Unable to verify your plan right now.');
      return null;
    }
  }

  private openWhatsapp(): void {
    const whatsappUrl = environment.aiCoach.whatsappUrl;
    if (!whatsappUrl) {
      // No WhatsApp line is configured, so send people to the contact page instead of a dead link.
      void this.router.navigate(['/contact']);
      return;
    }

    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  }

  private openCoachModal(): void {
    this.coachModalOpen.set(true);
  }
}

function isPlatformBrowserGlobal(): boolean {
  return typeof window !== 'undefined';
}

/** True when this page is inside a frame on a different site. Same-site frames are fine. */
function isFramedByAnotherSite(): boolean {
  if (!isPlatformBrowserGlobal() || window.parent === window) {
    return false;
  }

  try {
    return window.parent.location.origin !== window.location.origin;
  } catch {
    // Reading a cross-origin parent throws, which is itself the answer.
    return true;
  }
}
