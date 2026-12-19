import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, computed, effect, ElementRef, Inject, PLATFORM_ID, signal, ViewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { filter, firstValueFrom } from 'rxjs';
import { NavbarComponent } from './core/components/navbar/navbar.component';
import { FooterComponent } from './core/components/footer/footer.component';
import { ToastContainerComponent } from './shared/components/toast-container/toast-container.component';
import { AuthService } from './core/services/auth.service';
import { ToastService } from './core/services/toast.service';
import { UserService } from './core/services/user.service';
import { environment } from '../environments/environment';
import { AiCoachMessage, AiCoachService } from './core/services/ai-coach.service';
import { SeoService } from './core/services/seo.service';
import { APP_SIDEBAR_LINKS, isPrivatePath } from './core/navigation';

import { BrandLogoComponent } from './shared/components/brand-logo/brand-logo.component';
import { TypewriterComponent } from './shared/components/typewriter/typewriter.component';
import { ChatRevealTracker, isNearBottom } from './shared/components/typewriter/typewriter';
@Component({
    selector: 'app-root',
    imports: [CommonModule, FormsModule, RouterOutlet, RouterLink, RouterLinkActive, NavbarComponent, FooterComponent, ToastContainerComponent, BrandLogoComponent, TypewriterComponent],
    templateUrl: './app.component.html',
    styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'FoodbotUI';
  protected readonly sidebarItems = APP_SIDEBAR_LINKS;
  protected readonly coachButtonLabel = 'Ask the AI coach';
  protected readonly aiCoachEnabled = environment.aiCoach.enabled;
  protected readonly coachActionLoading = signal(false);
  protected readonly coachModalOpen = signal(false);
  protected readonly coachModalMinimized = signal(false);
  protected readonly coachModalMaximized = signal(false);
  protected readonly coachMessages = signal<AiCoachMessage[]>([]);
  protected readonly coachSending = signal(false);
  protected readonly currentUrl = signal('/');
  protected readonly sidebarCollapsed = signal(false);
  protected readonly mobileSidebarOpen = signal(false);
  protected coachDraft = '';
  /** Coach replies type out once; a reply already shown stays put when the window reopens. */
  protected readonly coachReveal = new ChatRevealTracker();
  @ViewChild('coachMessagesEl') private coachMessagesEl?: ElementRef<HTMLElement>;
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
    private aiCoachService: AiCoachService,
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
        this.mobileSidebarOpen.set(false);
        this.scrollToTop();
      });
  }

  protected toggleSidebarCollapsed(): void {
    this.sidebarCollapsed.update(current => !current);
  }

  protected toggleMobileSidebar(): void {
    this.mobileSidebarOpen.update(current => !current);
  }

  protected closeMobileSidebar(): void {
    this.mobileSidebarOpen.set(false);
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

  protected async signOut(): Promise<void> {
    await this.authService.signOut();
  }

  protected get currentSectionLabel(): string {
    const current = this.currentUrl();
    const match = this.sidebarItems.find(item => current === item.link || current.startsWith(`${item.link}/`));
    return match?.label || 'FoodBot';
  }

  protected get sidebarUserName(): string {
    const profile = this.userService.profile();
    const authUser = this.authService.user();
    return profile?.name || authUser?.fullName || authUser?.email?.split('@')[0] || 'FoodBot User';
  }

  protected get sidebarUserEmail(): string {
    const profile = this.userService.profile();
    const authUser = this.authService.user();
    return profile?.email || authUser?.email || '';
  }

  protected get sidebarUserInitial(): string {
    return this.sidebarUserName.charAt(0).toUpperCase();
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

  protected toggleCoachMinimize(): void {
    if (!this.coachModalOpen()) {
      return;
    }

    this.coachModalMinimized.update(current => !current);
  }

  protected toggleCoachMaximize(): void {
    if (!this.coachModalOpen()) {
      return;
    }

    const next = !this.coachModalMaximized();
    this.coachModalMaximized.set(next);
    if (next) {
      this.coachModalMinimized.set(false);
    }
  }

  protected closeCoachModal(): void {
    this.coachModalOpen.set(false);
    this.coachModalMinimized.set(false);
    this.coachModalMaximized.set(false);
  }

  protected async sendCoachMessage(): Promise<void> {
    const message = this.coachDraft.trim();
    if (!message || this.coachSending()) {
      return;
    }

    const nextMessages = [
      ...this.coachMessages(),
      this.createMessage('user', message)
    ];

    this.coachMessages.set(nextMessages);
    this.coachDraft = '';
    this.coachSending.set(true);
    this.scrollCoachToBottom();

    try {
      const reply = await this.aiCoachService.ask(nextMessages, message);
      this.coachMessages.update(current => [...current, this.createMessage('assistant', reply)]);
    } catch (error: any) {
      const fallback = error?.message || 'Unable to reach the AI Coach right now.';
      this.coachMessages.update(current => [...current, this.createMessage('assistant', fallback)]);
      this.toastService.error(fallback);
    } finally {
      this.coachSending.set(false);
    }
  }

  protected coachMessageKey(message: AiCoachMessage): string {
    return `${message.createdAt}|${message.role}`;
  }

  protected readonly trackCoachMessage = (_index: number, message: AiCoachMessage): string => this.coachMessageKey(message);

  /** Follows a typing reply unless the user scrolled up to read earlier messages. */
  protected followCoachReply(container: HTMLElement): void {
    if (isNearBottom(container)) {
      container.scrollTop = container.scrollHeight;
    }
  }

  private scrollCoachToBottom(): void {
    setTimeout(() => {
      const container = this.coachMessagesEl?.nativeElement;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    });
  }

  protected onCoachComposerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }

    event.preventDefault();
    void this.sendCoachMessage();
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
    this.coachModalMinimized.set(false);

    if (this.coachMessages().length === 0) {
      this.coachMessages.set([
        this.createMessage(
          'assistant',
          'Hi, I am your FoodBot AI Coach. Ask me about meals, macros, healthy swaps, cravings, or building better routines.'
        )
      ]);
    }
  }

  private createMessage(role: 'assistant' | 'user', content: string): AiCoachMessage {
    return {
      role,
      content,
      createdAt: new Date().toISOString()
    };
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
