import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { safeInternalRedirect } from '../../../../core/navigation/safe-redirect';

/** Values the retired Supabase email links added to the login URL. */
export const LEGACY_CALLBACK_KEYS = [
  'access_token',
  'refresh_token',
  'expires_in',
  'expires_at',
  'token_type',
  'provider_token',
  'code',
  'token',
  'type',
  'error',
  'error_code',
  'error_description',
  'sb'
];

const LEGACY_SESSION_KEYS = ['access_token', 'refresh_token', 'provider_token', 'code', 'token'];

@Component({
    selector: 'app-login',
    imports: [CommonModule, ReactiveFormsModule, RouterLink],
    templateUrl: './login.component.html',
    styleUrls: ['../auth-layout.css', './login.component.css']
})
export class LoginComponent implements OnInit {
  loginForm: FormGroup;
  loading = false;
  showPassword = false;
  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private toastService: ToastService,
    private router: Router,
    private route: ActivatedRoute,
    @Inject(PLATFORM_ID) private platformId: object
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]]
    });
  }

  ngOnInit() {
    const email = this.route.snapshot.queryParamMap.get('email');
    if (email) {
      this.loginForm.patchValue({ email });
    }

    if (this.route.snapshot.queryParamMap.get('verified') === '1') {
      this.toastService.success('Email verified successfully. Please sign in to continue.');
    } else if (this.route.snapshot.queryParamMap.get('verify') === '1') {
      this.toastService.info('Check your email to verify your FoodBot account.', 9000);
    } else if (this.route.snapshot.queryParamMap.get('passwordReset') === '1') {
      this.toastService.success('Password updated. Please sign in with your new password.');
    } else if (this.route.snapshot.queryParamMap.get('accountDeleted') === '1') {
      this.toastService.success('Your account has been marked for deletion.');
    }

    void this.discardLegacyCallbackParams();
  }

  async onSubmit() {
    if (this.loginForm.invalid) return;

    this.loading = true;
    try {
      await this.authService.signIn(this.loginForm.value.email, this.loginForm.value.password);
      this.toastService.success('Welcome back!');
      this.router.navigateByUrl(this.resolvePostAuthRedirect());
    } catch (error: any) {
      const message = error.message || 'Invalid email or password.';
      if (message.toLowerCase().includes('verify your email')) {
        this.toastService.info(message, 9000);
        await this.resendVerification(false);
      } else {
        this.toastService.error(message);
      }
    } finally {
      this.loading = false;
    }
  }

  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }

  async onForgotPassword(event: Event) {
    event.preventDefault();
    const email = (this.loginForm.value.email || '').trim();
    if (!email) {
      this.toastService.info('Enter your email address first.');
      return;
    }

    try {
      await this.authService.requestPasswordReset(email);
      // The API answers the same way whether or not the email has an account.
      this.toastService.info('If an account uses that email, we have sent it a password reset link.', 9000);
    } catch (error: any) {
      this.toastService.error(error?.message || 'Unable to send password reset email.');
    }
  }

  private async resendVerification(showSuccess = true) {
    const email = (this.loginForm.value.email || '').trim();
    if (!email) {
      return;
    }

    try {
      await this.authService.resendVerification(email);
      if (showSuccess) {
        this.toastService.info('Verification email sent. Check your inbox.', 9000);
      }
    } catch {
      // Login already displayed the primary verification message.
    }
  }

  /**
   * Old Supabase email links put an access_token (or a code) in the login URL. Such a token is
   * never turned into a session here: whoever crafted the link could otherwise sign this browser
   * in to their own account (login CSRF). Firebase verification and reset links come back as
   * ?verified=1 or ?passwordReset=1 instead. Leftover callback values are removed from the
   * address bar so they do not stay in history, referrers or error reports.
   */
  private async discardLegacyCallbackParams() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const hash = window.location.hash.startsWith('#') ? window.location.hash.substring(1) : window.location.hash;
    const hashParams = new URLSearchParams(hash);
    const queryParams = this.route.snapshot.queryParamMap;
    const present = LEGACY_CALLBACK_KEYS.filter(key => hashParams.has(key) || queryParams.has(key));
    if (present.length === 0) {
      return;
    }

    const nextQueryParams: Record<string, unknown> = { ...this.route.snapshot.queryParams };
    for (const key of LEGACY_CALLBACK_KEYS) {
      delete nextQueryParams[key];
    }

    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: nextQueryParams,
      replaceUrl: true,
      fragment: undefined
    });

    if (present.some(key => LEGACY_SESSION_KEYS.includes(key))) {
      this.toastService.info('That sign-in link is no longer used. Please sign in with your email and password.', 9000);
    }
  }

  private resolvePostAuthRedirect(): string {
    return safeInternalRedirect(this.route.snapshot.queryParamMap.get('redirect'));
  }
}
