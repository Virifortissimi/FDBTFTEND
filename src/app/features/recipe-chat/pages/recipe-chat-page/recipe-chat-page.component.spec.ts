import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RecipeChatPageComponent } from './recipe-chat-page.component';
import { Recipe, RecipeChatMessage, RecipeChatService } from '../../services/recipe-chat.service';
import { AuthService } from '../../../../core/services/auth.service';
import { EducationService } from '../../../../core/services/education.service';
import { ToastService } from '../../../../core/services/toast.service';
import { MealPlanService } from '../../../meal-planner/services/meal-plan.service';
import { TYPEWRITER_REDUCED_MOTION } from '../../../../shared/components/typewriter/typewriter.component';

const USER = 'Ada Test';

const recipe: Recipe = {
    id: 'r1', name: 'Jollof Rice', description: 'Smoky party rice.', cuisine: 'Nigerian',
    ingredients: '["2 cups rice"]', steps: '["Cook it"]',
    nutrition: '{"Calories":520,"Protein":"12g","Carbs":"80g","Fat":"14g"}',
    prepTimeMin: 10, cookTimeMin: 40, servings: 4, dietaryTags: []
};

function message(content: string, sender: string, at: string, extra: Partial<RecipeChatMessage> = {}): RecipeChatMessage {
    return { content, sender, createdAt: at, ...extra };
}

describe('RecipeChatPageComponent typing', () => {
    let messages: ReturnType<typeof signal<RecipeChatMessage[]>>;
    let isTyping: ReturnType<typeof signal<boolean>>;

    function setup(history: RecipeChatMessage[]): ComponentFixture<RecipeChatPageComponent> {
        messages = signal(history);
        isTyping = signal(false);
        TestBed.configureTestingModule({
            imports: [RecipeChatPageComponent],
            providers: [
                provideRouter([]),
                { provide: TYPEWRITER_REDUCED_MOTION, useValue: () => false },
                {
                    provide: RecipeChatService, useValue: {
                        messages, isTyping,
                        isConnected: signal(true), mode: signal('agent'), toolStatus: signal(null),
                        writeToolsEnabled: signal(false),
                        startConnection: () => Promise.resolve(), stopConnection: () => Promise.resolve(),
                        sendMessage: () => Promise.resolve()
                    }
                },
                { provide: AuthService, useValue: { user: () => ({ id: 'u1', fullName: USER }) } },
                { provide: EducationService, useValue: { fetchDismissals: () => undefined, isDismissed: () => true, dismiss: () => undefined } },
                { provide: ToastService, useValue: { info: () => undefined, success: () => undefined, error: () => undefined } },
                { provide: MealPlanService, useValue: {} }
            ]
        });
        const fixture = TestBed.createComponent(RecipeChatPageComponent);
        fixture.detectChanges();
        return fixture;
    }

    const root = (fixture: ComponentFixture<RecipeChatPageComponent>) => fixture.nativeElement as HTMLElement;
    const typewriters = (fixture: ComponentFixture<RecipeChatPageComponent>) =>
        Array.from(root(fixture).querySelectorAll('fb-typewriter')) as HTMLElement[];
    const shownText = (element: HTMLElement) => element.querySelector('.fb-typewriter__text')?.textContent ?? '';

    it('renders history instantly with its recipe card', () => {
        const fixture = setup([
            message('Jollof please', USER, '2026-12-01T10:00:00.000Z'),
            message('I found a great Nigerian recipe for you: Jollof Rice!', 'Chef Kora', '2026-12-01T10:00:01.000Z', { recipe })
        ]);

        const [reply] = typewriters(fixture);
        expect(shownText(reply)).toBe('I found a great Nigerian recipe for you: Jollof Rice!');
        expect(reply.classList).not.toContain('is-typing');
        expect(root(fixture).textContent).toContain('Save to meal plan');
        // User messages never go through the typewriter.
        expect(typewriters(fixture).length).toBe(1);
        expect(root(fixture).textContent).toContain('Jollof please');
    });

    it('types a new reply and shows its recipe card after the text', fakeAsync(() => {
        const fixture = setup([]);
        const text = 'I found a great Nigerian recipe for you: Jollof Rice!';
        messages.set([message(text, 'Chef Kora', '2026-12-19T10:00:00.000Z', { recipe })]);
        fixture.detectChanges();

        const [reply] = typewriters(fixture);
        expect(reply.classList).toContain('is-typing');
        expect(root(fixture).textContent).not.toContain('Save to meal plan');

        tick(200);
        expect(shownText(reply).length).toBeLessThan(text.length);

        tick(3000);
        flush();
        fixture.detectChanges();
        expect(shownText(reply)).toBe(text);
        expect(root(fixture).textContent).toContain('Save to meal plan');
        expect(root(fixture).querySelector('.fb-fade-in')).not.toBeNull();
    }));

    it('types replies one at a time, in order', fakeAsync(() => {
        const fixture = setup([]);
        messages.set([
            message('First reply here.', 'Chef Kora', '2026-12-19T10:00:00.000Z'),
            message('Second reply here.', 'Chef Kora', '2026-12-19T10:00:00.500Z')
        ]);
        fixture.detectChanges();

        const rows = () => typewriters(fixture).map(element => element.closest('.flex.gap-3') as HTMLElement);
        expect(rows()[1].style.display).toBe('none');

        tick(3000);
        flush();
        fixture.detectChanges();
        expect(rows()[1].style.display).toBe('');
        tick(3000);
        flush();
        fixture.detectChanges();
        expect(shownText(typewriters(fixture)[1])).toBe('Second reply here.');
    }));

    it('keeps typing the same row as a streamed reply grows', fakeAsync(() => {
        const fixture = setup([]);
        const at = '2026-12-19T10:00:00.000Z';
        messages.set([message('Doro wat is', 'Chef Ada', at, { streamId: 'm1', streaming: true })]);
        fixture.detectChanges();
        const first = typewriters(fixture)[0];

        tick(1200);
        messages.set([message('Doro wat is a spicy Ethiopian stew.', 'Chef Ada', at, { streamId: 'm1', streaming: true })]);
        fixture.detectChanges();
        expect(typewriters(fixture)[0]).toBe(first);

        tick(1200);
        messages.set([message('Doro wat is a spicy Ethiopian stew.', 'Chef Ada', at, { streamId: 'm1', streaming: false })]);
        fixture.detectChanges();
        tick(3000);
        flush();
        expect(shownText(first)).toBe('Doro wat is a spicy Ethiopian stew.');
        expect(first.classList).not.toContain('is-typing');
    }));

    it('shows a three-dot typing indicator while waiting for a reply', () => {
        const fixture = setup([]);
        isTyping.set(true);
        fixture.detectChanges();

        const dots = root(fixture).querySelector('.typing-dots');
        expect(dots).not.toBeNull();
        expect(dots!.children.length).toBe(3);
        expect(root(fixture).textContent).toContain('Chef Kora is typing');
    });
});
