import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AppComponent } from './app.component';
import { AuthService } from './core/services/auth.service';
import { UserService } from './core/services/user.service';
import { AiCoachService } from './core/services/ai-coach.service';
import { SeoService } from './core/services/seo.service';
import { TYPEWRITER_REDUCED_MOTION } from './shared/components/typewriter/typewriter.component';

describe('AppComponent AI coach typing', () => {
    let ask: jasmine.Spy;

    function setup(): ComponentFixture<AppComponent> {
        ask = jasmine.createSpy('ask').and.resolveTo('Swap white rice for ofada rice to add fibre.');
        TestBed.configureTestingModule({
            imports: [AppComponent],
            providers: [
                provideRouter([]),
                { provide: TYPEWRITER_REDUCED_MOTION, useValue: () => false },
                {
                    provide: AuthService, useValue: {
                        user: signal({ id: 'u1', fullName: 'Ada Test', email: 'ada@example.com' }),
                        initialized: signal(true), sessionHint: signal(false), signOut: () => Promise.resolve()
                    }
                },
                { provide: UserService, useValue: { profile: signal({ name: 'Ada Test' }), getProfile: () => of(null), syncTimeZone: () => undefined } },
                { provide: AiCoachService, useValue: { ask } },
                { provide: SeoService, useValue: { applyRouteDefaults: () => undefined } }
            ]
        });
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        return fixture;
    }

    const root = (fixture: ComponentFixture<AppComponent>) => fixture.nativeElement as HTMLElement;
    const replies = (fixture: ComponentFixture<AppComponent>) =>
        Array.from(root(fixture).querySelectorAll('.coach-modal fb-typewriter')) as HTMLElement[];
    const shown = (element: HTMLElement) => element.querySelector('.fb-typewriter__text')?.textContent ?? '';
    const open = (fixture: ComponentFixture<AppComponent>) => {
        (fixture.componentInstance as any).openCoachModal();
        fixture.detectChanges();
    };

    it('types the greeting and replies, then shows them instantly when reopened', fakeAsync(() => {
        const fixture = setup();
        open(fixture);

        const [greeting] = replies(fixture);
        expect(greeting.classList).toContain('is-typing');
        tick(3000);
        flush();
        expect(greeting.classList).not.toContain('is-typing');

        const app = fixture.componentInstance as any;
        app.coachDraft = 'How do I eat more fibre?';
        void app.sendCoachMessage();
        fixture.detectChanges();
        expect(root(fixture).querySelector('.coach-modal .typing-dots')).not.toBeNull();
        // The user's own message is plain text, never typed.
        expect(replies(fixture).length).toBe(1);

        tick();
        fixture.detectChanges();
        const reply = replies(fixture)[1];
        expect(root(fixture).querySelector('.coach-modal .typing-dots')).toBeNull();
        expect(reply.classList).toContain('is-typing');
        tick(3000);
        flush();
        expect(shown(reply)).toBe('Swap white rice for ofada rice to add fibre.');

        app.closeCoachModal();
        fixture.detectChanges();
        open(fixture);
        expect(replies(fixture).every(element => !element.classList.contains('is-typing'))).toBeTrue();
        expect(shown(replies(fixture)[1])).toBe('Swap white rice for ofada rice to add fibre.');
    }));
});
