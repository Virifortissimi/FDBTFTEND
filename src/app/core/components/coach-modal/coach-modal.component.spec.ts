import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { CoachModalComponent } from './coach-modal.component';
import { AiCoachService } from '../../services/ai-coach.service';
import { TYPEWRITER_REDUCED_MOTION } from '../../../shared/components/typewriter/typewriter.component';

@Component({
    imports: [CoachModalComponent],
    template: `<app-coach-modal [open]="open()" (closed)="open.set(false)"></app-coach-modal>`
})
class HostComponent {
    readonly open = signal(false);
}

describe('CoachModalComponent typing', () => {
    let ask: jasmine.Spy;

    function setup(): ComponentFixture<HostComponent> {
        ask = jasmine.createSpy('ask').and.resolveTo('Swap white rice for ofada rice to add fibre.');
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [
                { provide: TYPEWRITER_REDUCED_MOTION, useValue: () => false },
                { provide: AiCoachService, useValue: { ask } }
            ]
        });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return fixture;
    }

    const root = (fixture: ComponentFixture<HostComponent>) => fixture.nativeElement as HTMLElement;
    const modal = (fixture: ComponentFixture<HostComponent>) =>
        root(fixture).querySelector('app-coach-modal') as HTMLElement;
    const replies = (fixture: ComponentFixture<HostComponent>) =>
        Array.from(root(fixture).querySelectorAll('.coach-modal fb-typewriter')) as HTMLElement[];
    const shown = (element: HTMLElement) => element.querySelector('.fb-typewriter__text')?.textContent ?? '';
    const setOpen = (fixture: ComponentFixture<HostComponent>, value: boolean) => {
        fixture.componentInstance.open.set(value);
        fixture.detectChanges();
    };
    const coach = (fixture: ComponentFixture<HostComponent>) =>
        fixture.debugElement.children[0].componentInstance as any;

    it('types the greeting and replies, then shows them instantly when reopened', fakeAsync(() => {
        const fixture = setup();
        expect(modal(fixture).querySelector('.coach-modal')).toBeNull();
        setOpen(fixture, true);

        const [greeting] = replies(fixture);
        expect(greeting.classList).toContain('is-typing');
        tick(3000);
        flush();
        expect(greeting.classList).not.toContain('is-typing');

        const app = coach(fixture);
        app.draft = 'How do I eat more fibre?';
        void app.send();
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

        app.close();
        fixture.detectChanges();
        expect(root(fixture).querySelector('.coach-modal')).toBeNull();
        setOpen(fixture, true);
        expect(replies(fixture).every(element => !element.classList.contains('is-typing'))).toBeTrue();
        expect(shown(replies(fixture)[1])).toBe('Swap white rice for ofada rice to add fibre.');
    }));

    it('renders coach replies as Markdown', fakeAsync(() => {
        const fixture = setup();
        ask.and.resolveTo('### Swaps\n- **Ofada** rice\n- Beans <script>x</script>');
        setOpen(fixture, true);
        tick(3000);
        flush();

        const app = coach(fixture);
        app.draft = 'Swaps?';
        void app.send();
        tick();
        fixture.detectChanges();
        tick(3000);
        flush();

        const reply = replies(fixture)[1];
        expect(reply.querySelector('.fb-md-heading')?.textContent).toBe('Swaps');
        expect(reply.querySelectorAll('li').length).toBe(2);
        expect(reply.querySelector('li strong')?.textContent).toBe('Ofada');
        expect(reply.querySelector('script')).toBeNull();
    }));
});
