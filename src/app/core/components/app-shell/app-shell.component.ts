import { CommonModule } from '@angular/common';
import { Component, Input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { UserService } from '../../services/user.service';
import { APP_SIDEBAR_LINKS } from '../../navigation';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';

/**
 * The signed-in shell: sidebar, mobile drawer and the router outlet for app pages.
 * The app component loads it with `@defer`, so public visitors never download it.
 */
@Component({
    selector: 'app-shell',
    imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, BrandLogoComponent],
    templateUrl: './app-shell.component.html',
    // Sidebar first: the drawer rules in the shell stylesheet override it on small screens.
    styleUrls: ['./app-sidebar.css', './app-shell.component.css']
})
export class AppShellComponent {
  protected readonly sidebarItems = APP_SIDEBAR_LINKS;
  protected readonly sidebarCollapsed = signal(false);
  protected readonly mobileSidebarOpen = signal(false);
  private url = '/';

  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService
  ) {}

  /** The current address. A navigation also closes the mobile drawer. */
  @Input() set currentUrl(value: string) {
    this.url = value;
    this.mobileSidebarOpen.set(false);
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

  protected async signOut(): Promise<void> {
    await this.authService.signOut();
  }

  protected get currentSectionLabel(): string {
    const current = this.url;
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
}
