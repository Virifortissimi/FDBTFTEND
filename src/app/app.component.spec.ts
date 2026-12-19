import { signal } from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { AppComponent } from './app.component';
import { AuthService } from './core/services/auth.service';
import { UserService } from './core/services/user.service';
import { AiCoachService } from './core/services/ai-coach.service';
import { SeoService } from './core/services/seo.service';

describe('AppComponent lazy shell parts', () => {
    function setup(user: object | null): ComponentFixture<AppComponent> {
        TestBed.configureTestingModule({
            imports: [AppComponent],
            deferBlockBehavior: DeferBlockBehavior.Manual,
            providers: [
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                {
                    provide: AuthService, useValue: {
                        user: signal(user), token: signal(null),
                        initialized: signal(true), sessionHint: signal(false), signOut: () => Promise.resolve()
                    }
                },
                { provide: UserService, useValue: { profile: signal({ name: 'Ada Test' }), getProfile: () => of(null), syncTimeZone: () => undefined } },
                { provide: AiCoachService, useValue: { ask: () => Promise.resolve('') } },
                { provide: SeoService, useValue: { applyRouteDefaults: () => undefined } }
            ]
        });
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        return fixture;
    }

    const root = (fixture: ComponentFixture<AppComponent>) => fixture.nativeElement as HTMLElement;
    /** Completes every deferred block on the page (coach window, signed-in shell, navbar settings). */
    async function renderDeferred(fixture: ComponentFixture<AppComponent>): Promise<void> {
        for (const block of await fixture.getDeferBlocks()) {
            await block.render(DeferBlockState.Complete);
        }
        fixture.detectChanges();
    }

    it('loads the coach window only once the coach is opened', async () => {
        const fixture = setup(null);
        expect(root(fixture).querySelector('app-coach-modal')).toBeNull();

        (fixture.componentInstance as any).openCoachModal();
        fixture.detectChanges();
        await renderDeferred(fixture);

        expect(root(fixture).querySelector('app-coach-modal .coach-modal')).not.toBeNull();
        expect(root(fixture).querySelector('.coach-modal fb-typewriter')).not.toBeNull();
    });

    it('renders the signed-in sidebar from its deferred shell', async () => {
        const fixture = setup({ id: 'u1', fullName: 'Ada Test', email: 'ada@example.com' });
        expect(root(fixture).querySelector('.app-sidebar')).toBeNull();

        await renderDeferred(fixture);

        expect(root(fixture).querySelector('app-shell .app-sidebar')).not.toBeNull();
        expect(root(fixture).querySelector('app-shell router-outlet')).not.toBeNull();
        expect(root(fixture).querySelector('.app-sidebar__profile-copy strong')?.textContent).toBe('Ada Test');
    });
});
