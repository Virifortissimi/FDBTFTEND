import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { LoginComponent } from './login.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';

const settle = () => new Promise<void>(resolve => setTimeout(resolve));

describe('LoginComponent', () => {
  const originalUrl = window.location.href;
  let authService: jasmine.SpyObj<AuthService>;
  let toast: jasmine.SpyObj<ToastService>;
  let router: Router;
  let httpMock: HttpTestingController;

  function setup(query: Record<string, string>, hash = '') {
    history.replaceState(null, '', `/auth/login${hash}`);
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['signIn', 'requestPasswordReset', 'resendVerification']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'info', 'error']);

    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authService },
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query), queryParams: query } } }
      ]
    });

    router = TestBed.inject(Router);
    httpMock = TestBed.inject(HttpTestingController);
    spyOn(router, 'navigate').and.resolveTo(true);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => {
    httpMock.verify();
    history.replaceState(null, '', originalUrl);
  });

  describe('legacy callback links', () => {
    it('never exchanges an access token from the URL fragment for a session', async () => {
      setup({}, '#access_token=attacker.jwt.token&refresh_token=r&type=signup');
      await settle();

      httpMock.expectNone(() => true);
      expect(authService.signIn).not.toHaveBeenCalled();
      expect(router.navigateByUrl).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ replaceUrl: true, fragment: undefined }));
      expect(toast.info).toHaveBeenCalledWith(jasmine.stringMatching('no longer used'), 9000);
    });

    it('removes token values from the query string and keeps other parameters', async () => {
      setup({ access_token: 'attacker.jwt.token', code: 'abc', redirect: '/recipes' });
      await settle();

      httpMock.expectNone(() => true);
      const [, extras] = (router.navigate as jasmine.Spy).calls.mostRecent().args;
      expect(extras.queryParams).toEqual({ redirect: '/recipes' });
    });

    it('leaves a normal login URL alone', async () => {
      setup({ verified: '1' });
      await settle();

      expect(router.navigate).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('Email verified successfully. Please sign in to continue.');
    });

    it('confirms a password reset that came back from the email link', async () => {
      setup({ passwordReset: '1' });
      await settle();

      expect(toast.success).toHaveBeenCalledWith('Password updated. Please sign in with your new password.');
    });
  });

  describe('redirect after sign-in', () => {
    async function signInWith(redirect: string | undefined): Promise<string> {
      const component = setup(redirect === undefined ? {} : { redirect });
      authService.signIn.and.resolveTo({} as never);
      component.loginForm.setValue({ email: 'ada@example.com', password: 'correct-horse' });
      await component.onSubmit();
      return (router.navigateByUrl as jasmine.Spy).calls.mostRecent().args[0];
    }

    it('follows an internal path', async () => {
      expect(await signInWith('/recipes/jollof-rice')).toBe('/recipes/jollof-rice');
    });

    it('goes to the dashboard for another origin', async () => {
      expect(await signInWith('https://evil.example/phish')).toBe('/dashboard');
    });

    it('goes to the dashboard for a protocol-relative URL', async () => {
      expect(await signInWith('//evil.example')).toBe('/dashboard');
    });

    it('goes to the dashboard without a redirect', async () => {
      expect(await signInWith(undefined)).toBe('/dashboard');
    });
  });

  it('shows the same message whether or not the email has an account', async () => {
    const component = setup({});
    authService.requestPasswordReset.and.resolveTo(true);
    component.loginForm.patchValue({ email: 'nobody@example.com' });

    await component.onForgotPassword(new Event('click'));

    expect(toast.info).toHaveBeenCalledWith('If an account uses that email, we have sent it a password reset link.', 9000);
  });
});
