import { PLATFORM_ID } from '@angular/core';
import { TestBed, discardPeriodicTasks, fakeAsync, flush, flushMicrotasks, tick } from '@angular/core/testing';
import * as signalR from '@microsoft/signalr';
import { RecipeChatService } from './recipe-chat.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';

/** Stands in for the SignalR connection: tests push hub events and settle invocations. */
class FakeHub {
    state = signalR.HubConnectionState.Connected;
    readonly handlers = new Map<string, (...args: any[]) => void>();
    readonly invocations: { method: string; args: unknown[]; resolve: (value?: unknown) => void; reject: (error: unknown) => void }[] = [];

    on(name: string, handler: (...args: any[]) => void): void {
        this.handlers.set(name, handler);
    }

    start(): Promise<void> {
        return Promise.resolve();
    }

    stop(): Promise<void> {
        return Promise.resolve();
    }

    invoke(method: string, ...args: unknown[]): Promise<unknown> {
        return new Promise((resolve, reject) => this.invocations.push({ method, args, resolve, reject }));
    }

    emit(name: string, ...args: unknown[]): void {
        this.handlers.get(name)!(...args);
    }

    get last() {
        return this.invocations[this.invocations.length - 1];
    }
}

let hub: FakeHub;

class TestRecipeChatService extends RecipeChatService {
    protected override createConnection(): signalR.HubConnection {
        return hub as unknown as signalR.HubConnection;
    }
}

describe('RecipeChatService turns', () => {
    const USER = 'Ada Test';
    const TIMEOUT = RecipeChatService.TURN_IDLE_TIMEOUT_MS;
    let service: RecipeChatService;
    let toast: jasmine.SpyObj<ToastService>;

    beforeEach(() => {
        sessionStorage.clear();
        hub = new FakeHub();
        toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
        TestBed.configureTestingModule({
            providers: [
                { provide: ToastService, useValue: toast },
                { provide: PLATFORM_ID, useValue: 'browser' }
            ]
        });
        const auth = { user: () => ({ id: 'u1' }), ensureValidToken: async () => 'token' } as unknown as AuthService;
        service = TestBed.runInInjectionContext(() => new TestRecipeChatService(auth, 'browser' as unknown as object));
        service.mode.set('agent');
    });

    afterEach(() => sessionStorage.clear());

    const bot = () => service.messages().filter(message => message.sender !== USER);

    it('shows the final message instead of the streamed text', fakeAsync(() => {
        void service.sendMessage(USER, 'High-protein dinner?');
        hub.emit('ReceiveDelta', 's1', 'm1', 'Try egusi.\n\n```json\n{"recipe_ids": ["r1"]');
        expect(bot()[0].streaming).toBeTrue();

        hub.emit('ReceiveMessage', 'Chef Kora', 'Try egusi. Contains peanuts.');
        hub.last.resolve('session-1');
        flush();

        expect(bot().length).toBe(1);
        expect(bot()[0].content).toBe('Try egusi. Contains peanuts.');
        expect(bot()[0].streaming).toBeFalse();
        expect(bot()[0].stopped).toBeFalsy();
        expect(service.isTyping()).toBeFalse();

    }));

    it('stops a reply when nothing arrives for the idle time-out after the last delta', fakeAsync(() => {
        void service.sendMessage(USER, 'Jollof?');
        tick(TIMEOUT - 1000);
        hub.emit('ReceiveDelta', 's1', 'm1', 'Jollof rice is');
        tick(TIMEOUT - 1000);
        // Each delta restarts the timer.
        expect(bot()[0].streaming).toBeTrue();

        tick(1001);
        expect(bot()[0].streaming).toBeFalse();
        expect(bot()[0].stopped).toBeTrue();
        expect(bot()[0].content).toBe('Jollof rice is');
        expect(service.isTyping()).toBeFalse();
        expect(service.toolStatus()).toBeNull();
        discardPeriodicTasks();
    }));

    it('stops the typing dots when no reply comes at all', fakeAsync(() => {
        void service.sendMessage(USER, 'Hello?');
        expect(service.isTyping()).toBeTrue();
        hub.emit('ToolStatus', 'm1', 'search_recipes', 'running');
        expect(service.toolStatus()).toBe('Searching recipes…');

        tick(TIMEOUT + 1);
        expect(service.isTyping()).toBeFalse();
        expect(service.toolStatus()).toBeNull();
        expect(bot().length).toBe(1);
        expect(bot()[0]).toEqual(jasmine.objectContaining({ content: '', stopped: true }));
    }));

    it('marks a reply cut off when the call ends without the final message', fakeAsync(() => {
        void service.sendMessage(USER, 'Suya?');
        hub.emit('ReceiveDelta', 's1', 'm1', 'Suya is a');
        hub.last.resolve('session-1');
        flush();

        expect(bot()[0].streaming).toBeFalse();
        expect(bot()[0].stopped).toBeTrue();
        expect(service.isTyping()).toBeFalse();
    }));

    it('keeps the text so far and stops when the call fails', fakeAsync(() => {
        let failed = false;
        service.sendMessage(USER, 'Moi moi?').catch(() => failed = true);
        hub.emit('ReceiveDelta', 's1', 'm1', 'Moi moi is');
        hub.last.reject(new Error('Connection lost'));
        flush();

        expect(failed).toBeTrue();
        expect(bot()[0]).toEqual(jasmine.objectContaining({ content: 'Moi moi is', streaming: false, stopped: true }));
        expect(service.isTyping()).toBeFalse();
        expect(toast.error).toHaveBeenCalled();
    }));

    it('does not offer a retry when the plan limit is reached', fakeAsync(() => {
        service.sendMessage(USER, 'Again?').catch(() => undefined);
        hub.last.reject(new Error('HubException: You have reached your current plan limit for this feature.'));
        flush();

        expect(service.isTyping()).toBeFalse();
        expect(bot().length).toBe(0);
    }));

    it('lets a late final message replace a reply the timer stopped', fakeAsync(() => {
        void service.sendMessage(USER, 'Okra soup?');
        hub.emit('ReceiveDelta', 's1', 'm1', 'Okra soup');
        tick(TIMEOUT + 1);
        expect(bot()[0].stopped).toBeTrue();

        hub.emit('ReceiveMessage', 'Chef Kora', 'Okra soup is quick to make.');
        hub.last.resolve('session-1');
        flush();
        expect(bot().length).toBe(1);
        expect(bot()[0]).toEqual(jasmine.objectContaining({ content: 'Okra soup is quick to make.', stopped: false, streaming: false }));
    }));

    it('ends the turn on TurnComplete before the call returns', fakeAsync(() => {
        void service.sendMessage(USER, 'Egusi?');
        hub.emit('ReceiveDelta', 's1', 'm1', 'Egusi is');
        hub.emit('ReceiveMessage', 'Chef Kora', 'Egusi is a melon-seed soup.');
        hub.emit('TurnComplete', 's1', 'm1', 'length');
        flush();

        expect(service.isTyping()).toBeFalse();
        expect(bot()[0]).toEqual(jasmine.objectContaining({ sender: 'Chef Kora', content: 'Egusi is a melon-seed soup.', streaming: false }));
        expect(bot()[0].stopped).toBeFalsy();
        tick(TIMEOUT * 2);
        expect(bot()[0].stopped).toBeFalsy();
        hub.last.resolve('session-1');
        flush();
    }));

    it('shows a stopped turn when TurnComplete reports an error with no reply', fakeAsync(() => {
        void service.sendMessage(USER, 'Ofada?');
        hub.emit('TurnComplete', 's1', '', 'error');
        flush();

        expect(service.isTyping()).toBeFalse();
        expect(bot()[0]).toEqual(jasmine.objectContaining({ content: '', stopped: true }));
        hub.last.resolve('session-1');
        flush();
    }));

    it('labels streamed text as Chef Kora', fakeAsync(() => {
        void service.sendMessage(USER, 'Akara?');
        hub.emit('ReceiveDelta', 's1', 'm1', 'Akara');
        expect(bot()[0].sender).toBe('Chef Kora');
        hub.emit('TurnComplete', 's1', 'm1', 'complete');
        hub.last.resolve('session-1');
        flush();
    }));

    it('ends a normal turn without marking anything stopped', fakeAsync(() => {
        void service.sendMessage(USER, 'Plantain?');
        hub.emit('ReceiveMessage', 'Chef Kora', 'Fry it.');
        hub.last.resolve('session-1');
        flush();
        tick(TIMEOUT * 2);

        expect(bot().length).toBe(1);
        expect(bot()[0].stopped).toBeFalsy();
        expect(service.isTyping()).toBeFalse();
    }));

    it('sends the last message again on retry', fakeAsync(() => {
        void service.sendMessage(USER, 'Fufu?');
        tick(TIMEOUT + 1);
        void service.retryLastMessage(USER);
        expect(hub.invocations.length).toBe(2);
        expect(hub.last.args[1]).toBe('Fufu?');
        expect(service.isTyping()).toBeTrue();
        hub.last.resolve('s');
        hub.invocations[0].resolve('s');
        tick(TIMEOUT + 1);
        flush();
    }));

    describe('basic mode', () => {
        beforeEach(() => service.mode.set('basic'));

        const recipe = (id: string, name: string) => ({ id, name, cuisine: 'Nigerian', ingredients: [], steps: [], nutrition: {} });

        it('keeps every recipe card of a turn on its reply', fakeAsync(() => {
            void service.sendMessage(USER, 'High-protein dinner');
            hub.emit('ReceiveMessage', 'Chef Kora', 'Here are **3** matches:');
            hub.emit('ReceiveRecipe', recipe('r1', 'Suya'));
            hub.emit('ReceiveRecipe', recipe('r2', 'Egusi'));
            hub.emit('ReceiveRecipe', recipe('r3', 'Moi moi'));
            hub.emit('TurnComplete', 's1', 'm1', 'complete');
            hub.last.resolve();
            flush();

            expect(bot().length).toBe(1);
            expect(bot()[0].content).toBe('Here are **3** matches:');
            expect(bot()[0].recipes!.map(item => item.name)).toEqual(['Suya', 'Egusi', 'Moi moi']);
        }));

        it('shows quick replies after the reply and clears them when a new turn starts', fakeAsync(() => {
            void service.sendMessage(USER, 'Breakfast');
            hub.emit('ReceiveMessage', 'Chef Kora', 'Try akara.');
            hub.emit('ReceiveSuggestions', [' Quicker ones ', '', 'Vegetarian', 'Under 500 kcal', 'More', 'Too many']);
            hub.emit('TurnComplete', 's1', 'm1', 'complete');
            hub.last.resolve();
            flush();
            expect(service.suggestions()).toEqual(['Quicker ones', 'Vegetarian', 'Under 500 kcal', 'More']);

            void service.sendMessage(USER, 'Vegetarian');
            expect(service.suggestions()).toEqual([]);
            hub.last.resolve();
            flush();
            tick(TIMEOUT + 1);
        }));
    });
});
