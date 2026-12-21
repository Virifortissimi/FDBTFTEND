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
    let retryLastMessage: jasmine.Spy;
    let sendMessage: jasmine.Spy;
    let suggestions: ReturnType<typeof signal<string[]>>;
    let mode: ReturnType<typeof signal<string>>;

    function setup(history: RecipeChatMessage[]): ComponentFixture<RecipeChatPageComponent> {
        messages = signal(history);
        isTyping = signal(false);
        retryLastMessage = jasmine.createSpy('retryLastMessage').and.resolveTo();
        sendMessage = jasmine.createSpy('sendMessage').and.resolveTo();
        suggestions = signal<string[]>([]);
        mode = signal('agent');
        TestBed.configureTestingModule({
            imports: [RecipeChatPageComponent],
            providers: [
                provideRouter([]),
                { provide: TYPEWRITER_REDUCED_MOTION, useValue: () => false },
                {
                    provide: RecipeChatService, useValue: {
                        messages, isTyping,
                        isConnected: signal(true), mode, toolStatus: signal('Searching recipes…'), suggestions,
                        writeToolsEnabled: signal(false),
                        startConnection: () => Promise.resolve(), stopConnection: () => Promise.resolve(),
                        sendMessage, retryLastMessage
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
        messages.set([message('Doro wat is', 'Chef Kora', at, { streamId: 'm1', streaming: true })]);
        fixture.detectChanges();
        const first = typewriters(fixture)[0];

        tick(1200);
        messages.set([message('Doro wat is a spicy Ethiopian stew.', 'Chef Kora', at, { streamId: 'm1', streaming: true })]);
        fixture.detectChanges();
        expect(typewriters(fixture)[0]).toBe(first);

        tick(1200);
        messages.set([message('Doro wat is a spicy Ethiopian stew.', 'Chef Kora', at, { streamId: 'm1', streaming: false })]);
        fixture.detectChanges();
        tick(3000);
        flush();
        expect(shownText(first)).toBe('Doro wat is a spicy Ethiopian stew.');
        expect(first.classList).not.toContain('is-typing');
    }));

    it('renders reply Markdown as formatted text and hides leaked tool JSON', () => {
        const fixture = setup([
            message('**Jollof** plan:\n\n| Meal | kcal |\n|---|---|\n| Jollof | 520 |\n\n```json\n{"reason": "x", "recipe_ids": ["r1"]}\n```',
                'Chef Kora', '2026-12-01T10:00:01.000Z')
        ]);

        const [reply] = typewriters(fixture);
        expect(reply.querySelector('strong')?.textContent).toBe('Jollof');
        expect(reply.querySelector('.fb-md-table td')?.textContent).toBe('Jollof');
        expect(shownText(reply)).not.toContain('recipe_ids');
        expect(shownText(reply)).not.toContain('**');
    });

    it('shows the text so far and a retry under a reply that stopped', () => {
        const fixture = setup([
            message('Jollof please', USER, '2026-12-01T10:00:00.000Z'),
            message('Jollof rice is a', 'Chef Kora', '2026-12-01T10:00:01.000Z', { streamId: 'm1', stopped: true })
        ]);

        const note = root(fixture).querySelector('.chat-stopped') as HTMLElement;
        expect(note.textContent).toContain('Chef Kora stopped — try again');
        expect(shownText(typewriters(fixture)[0])).toBe('Jollof rice is a');
        expect(root(fixture).querySelector('.typing-dots')).toBeNull();

        (note.querySelector('button') as HTMLButtonElement).click();
        expect(retryLastMessage).toHaveBeenCalledWith(USER);

        // Once a newer message follows, the old note keeps its text but loses the button.
        messages.set([...messages(), message('Jollof please', USER, '2026-12-01T10:01:00.000Z')]);
        fixture.detectChanges();
        expect(root(fixture).querySelector('.chat-stopped button')).toBeNull();
    });

    it('shows a three-dot typing indicator while waiting for a reply', () => {
        const fixture = setup([]);
        isTyping.set(true);
        fixture.detectChanges();

        const dots = root(fixture).querySelector('.typing-dots');
        expect(dots).not.toBeNull();
        expect(dots!.children.length).toBe(3);
        expect(root(fixture).textContent).toContain('Chef Kora is typing');
    });

    describe('scrolling', () => {
        function scrollArea(fixture: ComponentFixture<RecipeChatPageComponent>): HTMLDivElement {
            const area = (fixture.nativeElement as HTMLElement).querySelector('.chat-scroll-area') as HTMLDivElement;
            area.style.flex = 'none';
            area.style.height = '200px';
            return area;
        }

        function longHistory(): RecipeChatMessage[] {
            return Array.from({ length: 30 }, (_, i) =>
                message(`Message number ${i} with enough words to take up a line.`, i % 2 ? USER : 'Chef Kora', `2026-01-01T10:${String(i).padStart(2, '0')}:00Z`));
        }

        it('does not pull the user back down when they scroll up', fakeAsync(() => {
            const fixture = setup(longHistory());
            const area = scrollArea(fixture);
            fixture.detectChanges();
            flush();

            area.dispatchEvent(new WheelEvent('wheel', { deltaY: -120 }));
            area.scrollTop = 0;
            area.dispatchEvent(new Event('scroll'));
            fixture.detectChanges();
            fixture.detectChanges();

            expect(area.scrollTop).toBe(0);
        }));

        it('still follows new messages while the user is at the bottom', fakeAsync(() => {
            const fixture = setup(longHistory());
            const area = scrollArea(fixture);
            fixture.detectChanges();
            area.scrollTop = area.scrollHeight;
            area.dispatchEvent(new Event('scroll'));
            fixture.detectChanges();

            messages.set([...messages(), message('A brand new reply.', USER, '2026-01-01T11:00:00Z')]);
            fixture.detectChanges();
            flush();

            expect(area.scrollHeight - area.scrollTop - area.clientHeight).toBeLessThanOrEqual(2);
        }));
    });

    it('splits the calorie bar by the macros, not all into carbs', () => {
        const fixture = setup([]);
        const egusi: Recipe = { ...recipe, nutrition: '{"Calories":694,"Protein":"42g","Carbs":"10g","Fat":"54g"}' };
        const page = fixture.componentInstance;

        const protein = page.getMacroPercentage(egusi, 'protein');
        const fat = page.getMacroPercentage(egusi, 'fat');
        const carbs = page.getMacroPercentage(egusi, 'carbs');

        expect(protein).toBeCloseTo(24.2, 1);
        expect(fat).toBeCloseTo(70, 1);
        expect(carbs).toBeCloseTo(5.8, 1);
        expect(protein + fat + carbs).toBeCloseTo(100, 0);
        expect(page.getMacroPercentage({ ...recipe, nutrition: '{}' }, 'carbs')).toBe(0);
    });

    it('keeps screen-reader live regions inside the chat so the page itself never scrolls', fakeAsync(() => {
        const fixture = setup([]);
        messages.set([message('A typed reply that gets a live region.', 'Chef Kora', '2026-01-01T10:00:00Z')]);
        fixture.detectChanges();
        flush();
        fixture.detectChanges();

        const root = fixture.nativeElement as HTMLElement;
        const area = root.querySelector('.chat-scroll-area') as HTMLElement;
        const live = Array.from(root.querySelectorAll('.fb-typewriter .sr-only')) as HTMLElement[];
        expect(live.length).toBeGreaterThan(0);
        for (const region of live) {
            expect(getComputedStyle(region).position).toBe('absolute');
            expect(area.contains(region.offsetParent)).toBeTrue();
        }
    }));

    describe('database chat', () => {
        const chipTexts = (fixture: ComponentFixture<RecipeChatPageComponent>) =>
            Array.from(root(fixture).querySelectorAll('.chat-chip')).map(chip => chip.textContent!.trim());

        it('shows starter chips on an empty chat and sends one as a message', () => {
            const fixture = setup([]);
            expect(chipTexts(fixture)).toEqual(['High-protein dinner', 'Cook with what I have', 'Quick breakfast', 'Under 500 kcal']);

            const chip = root(fixture).querySelector('.chat-chip') as HTMLButtonElement;
            expect(chip.tagName).toBe('BUTTON');
            expect(chip.type).toBe('button');
            chip.click();
            expect(sendMessage).toHaveBeenCalledWith(USER, 'High-protein dinner');
        });

        it('shows quick replies under the latest reply only, and drops them when a new turn starts', () => {
            const fixture = setup([
                message('Breakfast', USER, '2026-12-01T10:00:00.000Z'),
                message('Try **akara**.', 'Chef Kora', '2026-12-01T10:00:01.000Z')
            ]);
            suggestions.set(['Quicker ones', 'Vegetarian']);
            fixture.detectChanges();
            expect(chipTexts(fixture)).toEqual(['Quicker ones', 'Vegetarian']);
            // The chips follow the last reply in the list.
            const reply = typewriters(fixture)[0];
            const chips = root(fixture).querySelector('.chat-chips')!;
            expect(reply.compareDocumentPosition(chips) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

            (root(fixture).querySelectorAll('.chat-chip')[1] as HTMLButtonElement).click();
            expect(sendMessage).toHaveBeenCalledWith(USER, 'Vegetarian');

            // The user's new message starts a turn: old chips go, even before the service clears them.
            messages.set([...messages(), message('Vegetarian', USER, '2026-12-01T10:01:00.000Z')]);
            isTyping.set(true);
            fixture.detectChanges();
            expect(chipTexts(fixture)).toEqual([]);
        });

        it('shows replies as plain text, with no bubble, while the user keeps theirs', () => {
            const fixture = setup([
                message('Jollof please', USER, '2026-12-01T10:00:00.000Z'),
                message('Here is **one** match.', 'Chef Kora', '2026-12-01T10:00:01.000Z')
            ]);

            const reply = typewriters(fixture)[0].closest('.chat-reply') as HTMLElement;
            expect(reply).not.toBeNull();
            expect(reply.closest('.card, .chat-bubble')).toBeNull();
            const style = getComputedStyle(reply);
            expect(style.borderTopWidth).toBe('0px');
            expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)');

            const bubble = root(fixture).querySelector('.chat-bubble') as HTMLElement;
            expect(bubble.textContent).toContain('Jollof please');
            expect(getComputedStyle(bubble).borderTopWidth).toBe('1px');
        });

        it('renders every recipe card of a reply together', () => {
            const fixture = setup([
                message('Three matches:', 'Chef Kora', '2026-12-01T10:00:01.000Z', {
                    recipes: [recipe, { ...recipe, id: 'r2', name: 'Egusi Soup' }, { ...recipe, id: 'r3', name: 'Moi Moi' }]
                })
            ]);

            const group = root(fixture).querySelector('.chat-recipes') as HTMLElement;
            expect(group.classList).toContain('chat-recipes--grid');
            const titles = Array.from(group.querySelectorAll(':scope > .card h3')).map(title => title.textContent!.trim());
            expect(titles).toEqual(['Jollof Rice', 'Egusi Soup', 'Moi Moi']);
            expect(group.querySelectorAll('.chat-recipe-toggle').length).toBe(3);
        });

        it('hides tool status and action cards in basic mode', () => {
            const fixture = setup([
                message('Save Jollof to Monday?', 'Chef Kora', '2026-12-01T10:00:01.000Z', {
                    action: { actionId: 'a1', tool: 'save', summary: 'Save', expiresAt: '2099-01-01T00:00:00Z', state: 'pending' }
                })
            ]);
            expect(root(fixture).querySelector('.chat-tool-status')).not.toBeNull();
            expect(root(fixture).querySelector('.chat-action-card')).not.toBeNull();

            mode.set('basic');
            fixture.detectChanges();
            expect(root(fixture).querySelector('.chat-tool-status')).toBeNull();
            expect(root(fixture).querySelector('.chat-action-card')).toBeNull();
            expect(root(fixture).textContent).not.toMatch(/\bAI\b/);
        });

        it('shows compact cards with a "Show recipe" toggle when a reply has several recipes', () => {
            const fixture = setup([
                message('Two matches:', 'Chef Kora', '2026-12-01T10:00:01.000Z', {
                    recipes: [recipe, { ...recipe, id: 'r2', name: 'Egusi Soup' }]
                })
            ]);

            const cards = Array.from(root(fixture).querySelectorAll('.chat-recipes > .card')) as HTMLElement[];
            expect(cards.length).toBe(2);
            for (const card of cards) {
                expect(card.classList).toContain('chat-recipe--compact');
                expect(card.textContent).toContain('Calories');
                expect(card.textContent).toContain('Save to meal plan');
                expect(card.textContent).not.toContain('Ingredients');
            }

            const toggle = cards[0].querySelector('.chat-recipe-toggle') as HTMLButtonElement;
            expect(toggle.tagName).toBe('BUTTON');
            expect(toggle.getAttribute('aria-expanded')).toBe('false');
            expect(toggle.textContent!.trim()).toBe('Show recipe');

            toggle.click();
            fixture.detectChanges();
            expect(toggle.getAttribute('aria-expanded')).toBe('true');
            expect(toggle.textContent!.trim()).toBe('Hide recipe');
            const details = root(fixture).querySelector(`#${toggle.getAttribute('aria-controls')}`) as HTMLElement;
            expect(cards[0].contains(details)).toBeTrue();
            expect(details.textContent).toContain('Ingredients');
            expect(details.textContent).toContain('Method');
            expect(details.textContent).toContain('Where the calories come from');
            expect(cards[1].textContent).not.toContain('Ingredients');

            toggle.click();
            fixture.detectChanges();
            expect(toggle.getAttribute('aria-expanded')).toBe('false');
            expect(cards[0].textContent).not.toContain('Ingredients');
        });

        it('keeps the full card when a reply has one recipe', () => {
            const fixture = setup([
                message('One match:', 'Chef Kora', '2026-12-01T10:00:01.000Z', { recipes: [recipe] })
            ]);

            const card = root(fixture).querySelector('.chat-recipes > .card') as HTMLElement;
            expect(card.classList).not.toContain('chat-recipe--compact');
            expect(card.querySelector('.chat-recipe-toggle')).toBeNull();
            expect(card.textContent).toContain('Smoky party rice.');
            expect(card.textContent).toContain('Ingredients');
            expect(card.textContent).toContain('Where the calories come from');
        });
    });

    describe('coach button on this page', () => {
        let added: HTMLElement[] = [];
        afterEach(() => added.forEach(element => element.remove()));

        function fab(withChatPage: boolean): HTMLElement {
            const button = document.createElement('button');
            button.className = 'coach-fab';
            button.textContent = 'Ask the AI coach';
            added = [button];
            if (withChatPage) {
                added.push(document.createElement('app-recipe-chat-page'));
            }
            added.forEach(element => document.body.appendChild(element));
            return button;
        }

        it('sits above the composer, or is hidden on phones', () => {
            const button = fab(true);
            const style = getComputedStyle(button);
            if (window.innerWidth < 600) {
                expect(style.display).toBe('none');
            } else {
                // 8rem clears the composer (input plus its note) on every width.
                expect(parseFloat(style.bottom)).toBe(8 * parseFloat(getComputedStyle(document.documentElement).fontSize));
            }

            // Whatever this browser's width, the phone rule is there: hidden below 600px.
            const phoneRule = Array.from(document.styleSheets)
                .flatMap(sheet => { try { return Array.from(sheet.cssRules); } catch { return []; } })
                .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule && rule.conditionText.includes('599.98'))
                .flatMap(rule => Array.from(rule.cssRules) as CSSStyleRule[])
                .find(rule => rule.selectorText?.includes('app-recipe-chat-page') && rule.selectorText.includes('.coach-fab'));
            expect(phoneRule?.style.display).toBe('none');
        });

        it('keeps its usual place on other pages', () => {
            const style = getComputedStyle(fab(false));
            expect(style.display).not.toBe('none');
            expect(parseFloat(style.bottom)).toBeLessThanOrEqual(24);
        });
    });
});
