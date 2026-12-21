import { PLATFORM_ID } from '@angular/core';
import { TestBed, fakeAsync, flush } from '@angular/core/testing';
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
});
