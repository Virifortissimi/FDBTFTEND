import { Injectable, signal, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import * as signalR from '@microsoft/signalr';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { inject } from '@angular/core';

export interface Recipe {
    id: string;
    name: string;
    description: string;
    cuisine: string;
    ingredients: string; // JSON string
    steps: string; // JSON string
    nutrition: string; // JSON string
    prepTimeMin: number;
    cookTimeMin: number;
    servings: number;
    imageUrl?: string;
    dietaryTags: string[];
}

interface BackendRecipe {
    id?: string;
    name?: string;
    description?: string;
    cuisine?: string;
    ingredients?: unknown;
    steps?: unknown;
    nutrition?: unknown;
    prepTimeMin?: number;
    cookTimeMin?: number;
    servings?: number;
    imageUrl?: string;
    dietaryTags?: string[];
}

/** A write the agent proposed; it runs only when the user confirms. */
export interface AgentActionCard {
    actionId: string;
    tool: string;
    summary: string;
    expiresAt: string;
    state: 'pending' | 'working' | 'confirmed' | 'rejected' | 'failed';
    resultMessage?: string;
}

export type RecipeChatMessage = {
    sender: string;
    content: string;
    /** Older saved messages carry one card here; new turns use `recipes`. */
    recipe?: Recipe;
    /** Every recipe card of one reply, shown together under its text. */
    recipes?: Recipe[];
    createdAt?: string;
    /** Server message id while an agent reply is streaming. */
    streamId?: string;
    streaming?: boolean;
    /** The turn ended without a finished reply (error, time-out, cut-off): show what came and a retry. */
    stopped?: boolean;
    action?: AgentActionCard;
};

export type ChatMode = 'unknown' | 'agent' | 'basic';

const TOOL_LABELS: Record<string, string> = {
    search_recipes: 'Searching recipes…',
    get_recipe_details: 'Reading the recipe…',
    get_nutrition_info: 'Checking nutrition…',
    get_user_profile: 'Checking your preferences…',
    present_recipes: 'Preparing recipe cards…'
};

@Injectable({
    providedIn: 'root'
})
export class RecipeChatService {
    static readonly STORAGE_KEY_PREFIX = 'foodbot.recipe-chat.messages.v1';
    private static readonly MAX_CACHED_MESSAGES = 80;
    private static readonly MAX_CACHED_MESSAGE_AGE_MS = 30 * 24 * 60 * 60 * 1000;
    private hubConnection?: signalR.HubConnection;
    private apiUrl = environment.apiUrl.replace('/api/v1', ''); // Assuming hubs are at root
    private readonly minimumThinkingMs = 900;
    private readonly maxReconnectAttempts = 6;
    private reconnectAttempts = 0;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private stopRequested = false;
    private thinkingReadyAt = 0;
    private assistantRenderQueue = Promise.resolve();
    /** A turn stops itself when nothing arrives from the server for this long. */
    static TURN_IDLE_TIMEOUT_MS = 60_000;
    /** Counts turns, so a late reply to an older turn does not end the current one. */
    private turnId = 0;
    private turnActive = false;
    private turnWatchdog: ReturnType<typeof setTimeout> | null = null;

    messages = signal<RecipeChatMessage[]>([]);
    isConnected = signal(false);
    isTyping = signal(false);
    /** 'agent' when the AI agent answers, 'basic' for the rule-based fallback. */
    mode = signal<ChatMode>('unknown');
    writeToolsEnabled = signal(false);
    /** e.g. "Searching recipes…" while the agent runs a tool. */
    toolStatus = signal<string | null>(null);
    /** Quick replies for the latest turn; a new turn clears them. */
    suggestions = signal<string[]>([]);
    /** Who sent the current turn, so its recipe cards join the reply rather than the question. */
    private turnUser = '';
    private static readonly SESSION_KEY_PREFIX = 'foodbot.recipe-chat.session.v1';
    private toastService = inject(ToastService);

    constructor(
        private authService: AuthService,
        @Inject(PLATFORM_ID) private platformId: object
    ) {
        if (isPlatformBrowser(this.platformId)) {
            this.restoreMessages();

            this.hubConnection = this.createConnection(`${this.apiUrl}/hubs/recipe-chat`);

            this.hubConnection.on('ReceiveMessage', (sender: string, content: string) => {
                const index = this.replyInProgressIndex();
                if (index >= 0) {
                    // The final text replaces the streamed one: it can carry a server-added allergy
                    // warning, or drop a tool call the model leaked into the stream.
                    this.isTyping.set(false);
                    this.toolStatus.set(null);
                    this.updateMessage(index, { sender, content, streaming: false, stopped: false });
                    return;
                }

                void this.queueAssistantRender(() => {
                    this.toolStatus.set(null);
                    const last = this.messages().length - 1;
                    if (last >= 0 && this.messages()[last].stopped && !this.messages()[last].content) {
                        // A late reply fills the empty "stopped" bubble instead of adding another.
                        this.updateMessage(last, { sender, content, stopped: false });
                        return;
                    }
                    this.appendMessage({ sender, content });
                });
            });

            this.hubConnection.on('ReceiveDelta', (_sessionId: string, messageId: string, chunk: string) => {
                this.isTyping.set(false);
                this.touchTurn();
                const index = this.messages().findIndex(message => message.streamId === messageId);
                if (index >= 0) {
                    const current = this.messages()[index];
                    this.updateMessage(index, { content: current.content + chunk, streaming: true, stopped: false }, false);
                } else {
                    this.appendMessage({ sender: 'Chef Kora', content: chunk, streamId: messageId, streaming: true }, false);
                }
            });

            this.hubConnection.on('ToolStatus', (_messageId: string, tool: string, state: string) => {
                this.touchTurn();
                this.toolStatus.set(state === 'running' ? (TOOL_LABELS[tool] ?? 'Working…') : null);
            });

            this.hubConnection.on('ConfirmAction', (action: { actionId: string; tool: string; summary: string; expiresAt: string }) => {
                this.isTyping.set(false);
                this.appendMessage({
                    sender: 'Chef Kora',
                    content: action.summary,
                    action: { actionId: action.actionId, tool: action.tool, summary: action.summary, expiresAt: action.expiresAt, state: 'pending' }
                });
            });

            this.hubConnection.on('ActionResult', (actionId: string, ok: boolean, message: string) => {
                const index = this.messages().findIndex(item => item.action?.actionId === actionId);
                if (index >= 0) {
                    const action = this.messages()[index].action!;
                    const state: AgentActionCard['state'] = ok ? 'confirmed' : action.state === 'working' ? 'failed' : 'rejected';
                    this.updateMessage(index, { action: { ...action, state, resultMessage: message } });
                }

                if (ok) {
                    this.toastService.success(message || 'Done.');
                }
            });

            this.hubConnection.on('ReceiveMode', (_sessionId: string, mode: string) => {
                this.mode.set(mode === 'basic' ? 'basic' : 'agent');
            });

            // Always the last event of a turn: whatever the reason, the turn is over.
            this.hubConnection.on('TurnComplete', (_sessionId: string, _messageId: string, reason: string) => {
                void this.completeTurn(this.turnId, reason);
            });

            this.hubConnection.on('ReceiveSuggestions', (suggestions: string[]) => {
                const chips = (Array.isArray(suggestions) ? suggestions : [])
                    .map(item => String(item ?? '').trim()).filter(Boolean).slice(0, 4);
                void this.queueAssistantRender(() => this.suggestions.set(chips));
            });

            this.hubConnection.on('ReceiveRecipe', (recipe: BackendRecipe) => {
                const normalizedRecipe = this.normalizeRecipe(recipe);
                void this.queueAssistantRender(() => {
                    // Several cards in one turn sit together under that turn's reply.
                    const last = this.messages().length - 1;
                    const reply = this.messages()[last];
                    if (reply && reply.sender !== this.turnUser && !reply.action && !reply.stopped) {
                        this.updateMessage(last, { recipes: [...(reply.recipes ?? []), normalizedRecipe] });
                        return;
                    }
                    this.appendMessage({
                        sender: 'Chef Kora',
                        content: `I found a great ${normalizedRecipe.cuisine} recipe for you: ${normalizedRecipe.name}!`,
                        recipes: [normalizedRecipe]
                    });
                });
            });
        }
    }

    async startConnection() {
        if (!isPlatformBrowser(this.platformId)) return;
        try {
            if (this.hubConnection) {
                this.stopRequested = false;
                await this.hubConnection.start();
                this.isConnected.set(true);
                void this.refreshMode();
                if (this.reconnectAttempts > 0) {
                    this.toastService.success('Reconnected to Chef Kora.');
                }
                this.reconnectAttempts = 0;
            }
        } catch {
            if (this.stopRequested) {
                return;
            }

            // Tell the user once, then back off quietly instead of showing a new
            // error every five seconds for as long as the connection is down.
            this.reconnectAttempts++;
            if (this.reconnectAttempts === 1) {
                this.toastService.error('Could not reach Chef Kora. Trying again...');
            }

            if (this.reconnectAttempts > this.maxReconnectAttempts) {
                this.toastService.error('Chef Kora is unavailable right now. Please try again later.');
                return;
            }

            const delayMs = Math.min(30_000, 2_000 * 2 ** (this.reconnectAttempts - 1));
            this.reconnectTimer = setTimeout(() => this.startConnection(), delayMs);
        }
    }

    async stopConnection() {
        this.stopRequested = true;
        this.reconnectAttempts = 0;
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        if (this.hubConnection) {
            await this.hubConnection.stop();
        }
        this.isConnected.set(false);
        this.isTyping.set(false);
        this.clearWatchdog();
        this.turnActive = false;
    }

    async sendMessage(user: string, message: string) {
        if (this.hubConnection && this.hubConnection.state === signalR.HubConnectionState.Connected) {
            this.appendMessage({ sender: user, content: message });
            this.turnUser = user;
            this.suggestions.set([]);
            this.thinkingReadyAt = Date.now() + this.minimumThinkingMs;
            this.isTyping.set(true);
            const turn = this.beginTurn();

            try {
                if (this.mode() === 'agent') {
                    const sessionId = await this.hubConnection.invoke<string>('SendAgentMessage', this.readSessionId(), message, ['confirm']);
                    this.storeSessionId(sessionId);
                } else {
                    await this.hubConnection.invoke('SendMessage', user, message);
                }
                await this.endTurn(turn);
            } catch (error) {
                const messageText = this.extractErrorMessage(error);
                const limitReached = messageText.includes('plan limit');
                // A plan limit is not a hiccup: the toast explains it and "try again" would not help.
                this.stopTurn(turn, !limitReached);
                this.toastService.error(messageText || 'Could not send your message. Please try again.');
                throw error;
            } finally {
                this.toolStatus.set(null);
            }
        }
    }

    /** Sends the user's last message again, after a turn stopped. */
    async retryLastMessage(user: string): Promise<void> {
        const last = [...this.messages()].reverse().find(item => item.sender === user);
        if (last && !this.isTyping()) {
            await this.sendMessage(user, last.content);
        }
    }

    /** Builds the hub connection; tests replace it with a fake. */
    protected createConnection(url: string): signalR.HubConnection {
        return new signalR.HubConnectionBuilder()
            .withUrl(url, {
                accessTokenFactory: async () => await this.authService.ensureValidToken() || ''
            })
            .withAutomaticReconnect()
            .build();
    }

    private beginTurn(): number {
        this.turnId++;
        this.turnActive = true;
        this.armWatchdog(this.turnId);
        return this.turnId;
    }

    /** Any sign of life from the server restarts the idle timer. */
    private touchTurn(): void {
        if (!this.turnActive) {
            // A reply resumed after the timer had stopped the turn: watch it again.
            this.turnActive = true;
        }
        this.armWatchdog(this.turnId);
    }

    private armWatchdog(turn: number): void {
        this.clearWatchdog();
        this.turnWatchdog = setTimeout(() => this.stopTurn(turn, true), RecipeChatService.TURN_IDLE_TIMEOUT_MS);
    }

    private clearWatchdog(): void {
        if (this.turnWatchdog !== null) {
            clearTimeout(this.turnWatchdog);
            this.turnWatchdog = null;
        }
    }

    /**
     * The server finished the call. A normal turn has sent its final ReceiveMessage by now, so a
     * reply still streaming, or no reply at all, means it was cut off.
     */
    private async endTurn(turn: number): Promise<void> {
        // Rule-based replies wait in the render queue for the "thinking" pause.
        await this.assistantRenderQueue;
        if (turn !== this.turnId || !this.turnActive) {
            return;
        }

        const cutOff = this.messages().some(message => message.streaming) || this.isTyping();
        if (cutOff) {
            this.stopTurn(turn, true);
            return;
        }

        this.turnActive = false;
        this.clearWatchdog();
    }

    /**
     * The server's TurnComplete. The final text (already tidied if the reply was cut short) has
     * arrived by now, so the turn ends cleanly; only an error with no reply is shown as stopped.
     */
    private async completeTurn(turn: number, reason: string): Promise<void> {
        await this.assistantRenderQueue;
        if (turn !== this.turnId || !this.turnActive) {
            return;
        }

        const failed = reason === 'error' || reason === 'provider_error';
        const hasReply = this.messages().some(message => message.streaming) || !this.isTyping();
        if (failed && !hasReply) {
            this.stopTurn(turn, true);
            return;
        }

        this.turnActive = false;
        this.clearWatchdog();
        this.isTyping.set(false);
        this.toolStatus.set(null);
        const index = this.messages().findIndex(message => message.streaming);
        if (index >= 0) {
            this.updateMessage(index, { streaming: false });
        }
    }

    /** Stops the typing indicator and keeps the text so far, marked as stopped. */
    private stopTurn(turn: number, markStopped: boolean): void {
        if (turn !== this.turnId) {
            return;
        }

        this.turnActive = false;
        this.clearWatchdog();
        const waitingForReply = this.isTyping();
        this.isTyping.set(false);
        this.toolStatus.set(null);

        const index = this.messages().findIndex(message => message.streaming);
        if (index >= 0) {
            this.updateMessage(index, { streaming: false, stopped: markStopped || undefined });
        } else if (markStopped && waitingForReply) {
            this.appendMessage({ sender: 'Chef Kora', content: '', stopped: true });
        }
    }

    /** The reply the final ReceiveMessage belongs to: the one streaming, or one that was stopped mid-stream. */
    private replyInProgressIndex(): number {
        const streaming = this.messages().findIndex(message => message.streaming);
        if (streaming >= 0) {
            return streaming;
        }

        const last = this.messages().length - 1;
        const message = this.messages()[last];
        return message?.stopped && message.streamId ? last : -1;
    }

    /** Runs a write the agent proposed (save to plan, shopping list, log meal). */
    async confirmAction(actionId: string) {
        await this.decideAction(actionId, 'ConfirmAction');
    }

    async rejectAction(actionId: string) {
        await this.decideAction(actionId, 'RejectAction');
    }

    private async decideAction(actionId: string, method: 'ConfirmAction' | 'RejectAction') {
        const index = this.messages().findIndex(item => item.action?.actionId === actionId);
        if (index < 0 || !this.hubConnection || this.messages()[index].action?.state !== 'pending') {
            return;
        }

        const action = this.messages()[index].action!;
        if (Date.parse(action.expiresAt) < Date.now()) {
            this.updateMessage(index, { action: { ...action, state: 'failed', resultMessage: 'This suggestion expired. Ask again.' } });
            return;
        }

        this.updateMessage(index, { action: { ...action, state: method === 'ConfirmAction' ? 'working' : 'rejected' } });
        try {
            await this.hubConnection.invoke(method, actionId);
        } catch (error) {
            this.updateMessage(index, { action: { ...action, state: 'pending' } });
            this.toastService.error(this.extractErrorMessage(error) || 'Could not complete that action.');
        }
    }

    private async refreshMode(): Promise<void> {
        try {
            const result = await this.hubConnection!.invoke<{ mode: string; writeTools: boolean }>('GetChatMode');
            this.mode.set(result?.mode === 'agent' ? 'agent' : 'basic');
            this.writeToolsEnabled.set(!!result?.writeTools);
        } catch {
            // Older servers have no GetChatMode: keep the rule-based SendMessage path.
            this.mode.set('basic');
        }
    }

    private updateMessage(index: number, patch: Partial<RecipeChatMessage>, persist = true): void {
        const next = [...this.messages()];
        next[index] = { ...next[index], ...patch };
        this.messages.set(next);
        if (persist) {
            this.persistMessages();
        }
    }

    private sessionStorageKey(): string {
        return `${RecipeChatService.SESSION_KEY_PREFIX}.${this.authService.user()?.id || 'anonymous'}`;
    }

    private readSessionId(): string | null {
        try {
            return sessionStorage.getItem(this.sessionStorageKey());
        } catch {
            return null;
        }
    }

    private storeSessionId(sessionId: string | null | undefined): void {
        try {
            if (sessionId) {
                sessionStorage.setItem(this.sessionStorageKey(), sessionId);
            }
        } catch {
            // Storage can be unavailable (private mode); the server starts a new session.
        }
    }

    clearHistory(): void {
        this.messages.set([]);
        this.suggestions.set([]);
        this.persistMessages();
        try {
            sessionStorage.removeItem(this.sessionStorageKey());
        } catch {
            // Ignore unavailable storage.
        }
    }

    private queueAssistantRender(render: () => void) {
        this.assistantRenderQueue = this.assistantRenderQueue.then(async () => {
            const waitMs = Math.max(0, this.thinkingReadyAt - Date.now());

            if (waitMs > 0) {
                await new Promise(resolve => setTimeout(resolve, waitMs));
            }

            this.isTyping.set(false);
            render();
        });

        return this.assistantRenderQueue;
    }

    private appendMessage(message: RecipeChatMessage, persist = true): void {
        const next = this.trimMessages([
            ...this.messages(),
            {
                ...message,
                createdAt: message.createdAt || new Date().toISOString()
            }
        ]);
        this.messages.set(next);
        if (persist) {
            this.persistMessages();
        }
    }

    private restoreMessages(): void {
        try {
            const raw = sessionStorage.getItem(this.storageKey());
            if (!raw) {
                return;
            }

            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                this.messages.set(this.trimMessages(parsed
                    .filter(item => item?.sender && (item?.content || item?.stopped))
                    .map(item => ({
                        ...item,
                        streaming: false,
                        createdAt: item.createdAt || new Date().toISOString()
                    }))));
            }
        } catch {
            sessionStorage.removeItem(this.storageKey());
        }
    }

    /**
     * Chat history is kept per tab (sessionStorage): it can hold diet and allergy details, so it
     * goes away when the tab closes instead of staying on the device. Sign-out also clears it.
     */
    private persistMessages(): void {
        if (!isPlatformBrowser(this.platformId)) {
            return;
        }

        try {
            sessionStorage.setItem(this.storageKey(), JSON.stringify(this.messages()));
        } catch {
            // Storage can be full or unavailable; the chat still works without it.
        }
    }

    private trimMessages(messages: RecipeChatMessage[]): RecipeChatMessage[] {
        const cutoff = Date.now() - RecipeChatService.MAX_CACHED_MESSAGE_AGE_MS;
        return messages
            .filter(message => {
                const timestamp = Date.parse(message.createdAt ?? '');
                return Number.isFinite(timestamp) && timestamp >= cutoff;
            })
            .slice(-RecipeChatService.MAX_CACHED_MESSAGES);
    }

    private storageKey(): string {
        return `${RecipeChatService.STORAGE_KEY_PREFIX}.${this.authService.user()?.id || 'anonymous'}`;
    }

    private normalizeRecipe(recipe: BackendRecipe): Recipe {
        return {
            id: recipe.id ?? '',
            name: recipe.name ?? 'Recipe',
            description: recipe.description ?? '',
            cuisine: recipe.cuisine ?? 'African',
            ingredients: JSON.stringify(this.normalizeIngredients(recipe.ingredients)),
            steps: JSON.stringify(this.normalizeSteps(recipe.steps)),
            nutrition: JSON.stringify(this.normalizeNutrition(recipe.nutrition)),
            prepTimeMin: recipe.prepTimeMin ?? 0,
            cookTimeMin: recipe.cookTimeMin ?? 0,
            servings: recipe.servings ?? 0,
            imageUrl: recipe.imageUrl,
            dietaryTags: Array.isArray(recipe.dietaryTags) ? recipe.dietaryTags : []
        };
    }

    private normalizeIngredients(value: unknown): string[] {
        if (!Array.isArray(value)) {
            return [];
        }

        return value
            .map(item => {
                if (typeof item === 'string') {
                    return item.trim();
                }

                if (item && typeof item === 'object') {
                    const ingredient = item as {
                        name?: string;
                        quantity?: number | string;
                        unit?: string;
                    };

                    const quantity = ingredient.quantity == null ? '' : String(ingredient.quantity).trim();
                    const unit = (ingredient.unit ?? '').trim();
                    const name = (ingredient.name ?? '').trim();
                    return [quantity, unit, name].filter(Boolean).join(' ').trim();
                }

                return '';
            })
            .filter(Boolean);
    }

    private normalizeSteps(value: unknown): string[] {
        if (!Array.isArray(value)) {
            return [];
        }

        return value
            .slice()
            .sort((a, b) => {
                const aOrder = typeof a === 'object' && a && 'order' in a ? Number((a as { order?: number }).order ?? 0) : 0;
                const bOrder = typeof b === 'object' && b && 'order' in b ? Number((b as { order?: number }).order ?? 0) : 0;
                return aOrder - bOrder;
            })
            .map(step => {
                if (typeof step === 'string') {
                    return step.trim();
                }

                if (step && typeof step === 'object') {
                    return ((step as { instruction?: string }).instruction ?? '').trim();
                }

                return '';
            })
            .filter(Boolean);
    }

    private normalizeNutrition(value: unknown): Record<string, string | number> {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return { Calories: 0, Protein: '0g', Carbs: '0g', Fat: '0g' };
        }

        const nutrition = value as {
            calories?: number;
            Calories?: number;
            proteinG?: number;
            ProteinG?: number;
            carbsG?: number;
            CarbsG?: number;
            fatG?: number;
            FatG?: number;
        };

        const calories = nutrition.calories ?? nutrition.Calories ?? 0;
        const protein = nutrition.proteinG ?? nutrition.ProteinG ?? 0;
        const carbs = nutrition.carbsG ?? nutrition.CarbsG ?? 0;
        const fat = nutrition.fatG ?? nutrition.FatG ?? 0;

        return {
            Calories: calories,
            Protein: `${protein}g`,
            Carbs: `${carbs}g`,
            Fat: `${fat}g`
        };
    }

    private extractErrorMessage(error: unknown): string {
        let message = typeof error === 'object' && error && 'message' in error
            ? String((error as { message?: string }).message ?? '').trim()
            : '';

        if (!message) {
            return '';
        }

        message = message.replace(/^Error:\s*/i, '').trim();
        message = message.replace(/^An unexpected error occurred invoking '.*?' on the server\.\s*/i, '').trim();
        message = message.replace(/^HubException:\s*/i, '').trim();

        const entitlementMessage = 'You have reached your current plan limit for this feature';
        if (message.includes(entitlementMessage)) {
            return entitlementMessage;
        }

        return message.replace(/\.+$/, '').trim();
    }
}
