import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewChecked, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RecipeChatService, Recipe, RecipeChatMessage } from '../../services/recipe-chat.service';
import { AuthService } from '../../../../core/services/auth.service';

import { TooltipDirective } from '../../../../shared/directives/tooltip.directive';

import { EducationService } from '../../../../core/services/education.service';
import { FeatureEducationCardComponent } from '../../../../shared/components/feature-education-card/feature-education-card.component';
import { ToastService } from '../../../../core/services/toast.service';
import { DayPlan, MealPlanService } from '../../../meal-planner/services/meal-plan.service';
import { TypewriterComponent } from '../../../../shared/components/typewriter/typewriter.component';
import { ChatRevealTracker } from '../../../../shared/components/typewriter/typewriter';

@Component({
    selector: 'app-recipe-chat-page',
    imports: [CommonModule, FormsModule, RouterLink, TooltipDirective, FeatureEducationCardComponent, TypewriterComponent],
    templateUrl: './recipe-chat-page.component.html',
    styleUrl: './recipe-chat-page.component.css'
})

export class RecipeChatPageComponent implements OnInit, OnDestroy, AfterViewChecked {
    @ViewChild('scrollContainer') private scrollContainer!: ElementRef;
    private readonly autoScrollThresholdPx = 48;
    private shouldStickToBottom = true;
    private pendingAutoScroll = true;
    /** Content height at the last check: we only follow the bottom when content grows. */
    private lastScrollHeight = 0;
    /** Which replies have been shown in full; only newer ones type out. */
    readonly reveal = new ChatRevealTracker();

    userInput = '';
    userName = signal('');
    savePlanModalOpen = false;
    savingRecipe = false;
    recipeToSave: Recipe | null = null;
    savePlanDays: DayPlan[] = [];
    selectedSaveDayName = '';
    private savePlanName = 'Weekly Plan';
    private savePlanWeekStart = new Date().toISOString().split('T')[0];

    private classicNames = [
        'Chef Kofi', 'Zuri Enthusiast', 'Amara Cook', 'Obinna Gourmet',
        'Abeni Foodie', 'Kwame Kitchen', 'Nia Nutritionist', 'Tunde Taste'
    ];

    /** Quick replies for an empty chat. */
    readonly starterChips = ['High-protein dinner', 'Cook with what I have', 'Quick breakfast', 'Under 500 kcal'];

    constructor(
        public chatService: RecipeChatService,
        private authService: AuthService,
        public educationService: EducationService,
        private toastService: ToastService,
        private mealPlanService: MealPlanService
    ) { }

    ngOnInit() {
        this.educationService.fetchDismissals();

        const user = this.authService.user();
        if (user && user.fullName) {
            this.userName.set(user.fullName);
        } else {
            const randomIndex = Math.floor(Math.random() * this.classicNames.length);
            this.userName.set(this.classicNames[randomIndex]);
        }

        // Messages already here when the page opens are history: they render instantly.
        this.reveal.settleAll(this.chatService.messages().map(message => this.messageKey(message)));

        this.chatService.startConnection();

        // Listen for connection status if service had it, but for now just a toast on start
        this.toastService.info('Connecting to Chef Kora...', 2000);
    }

    ngOnDestroy() {
        this.chatService.stopConnection();
    }

    /**
     * Runs after every change detection, including the ones a scroll event triggers. Scrolling
     * to the bottom here unconditionally snapped the user back while they tried to scroll up,
     * so we only follow when the content actually grew (new message, card, typed text).
     */
    ngAfterViewChecked() {
        const container = this.scrollContainer?.nativeElement as HTMLDivElement | undefined;
        if (!container) {
            return;
        }

        const grew = container.scrollHeight > this.lastScrollHeight;
        this.lastScrollHeight = container.scrollHeight;
        if (this.pendingAutoScroll || (this.shouldStickToBottom && grew)) {
            this.scrollToBottom();
            this.pendingAutoScroll = false;
        }
    }

    /** Scrolling up with the wheel stops following at once, before any distance check. */
    onWheel(event: WheelEvent): void {
        if (event.deltaY < 0) {
            this.shouldStickToBottom = false;
            this.pendingAutoScroll = false;
        }
    }

    sendMessage(prompt?: string) {
        const text = prompt || this.userInput.trim();
        if (!text) return;

        this.shouldStickToBottom = true;
        this.pendingAutoScroll = true;
        this.chatService.sendMessage(this.userName(), text);
        this.userInput = '';
    }

    onScroll(): void {
        const container = this.scrollContainer?.nativeElement as HTMLDivElement | undefined;
        if (!container) {
            return;
        }

        const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
        this.shouldStickToBottom = distanceFromBottom <= this.autoScrollThresholdPx;
    }

    /** Stable per message, so streamed updates keep the same row (and its typing state). */
    messageKey(message: RecipeChatMessage): string {
        return `${message.createdAt ?? ''}|${message.sender}`;
    }

    readonly trackMessage = (_index: number, message: RecipeChatMessage): string => this.messageKey(message);

    /** Replies type one at a time: a later reply waits, hidden, until earlier ones finish. */
    isHeld(message: RecipeChatMessage): boolean {
        if (message.sender === this.userName()) {
            return false;
        }

        const key = this.messageKey(message);
        if (this.reveal.isSettled(key)) {
            return false;
        }

        const replyKeys = this.chatService.messages()
            .filter(item => item.sender !== this.userName())
            .map(item => this.messageKey(item));
        return this.reveal.firstUnsettled(replyKeys) !== key;
    }

    /** Recipe and action cards appear once the reply text has finished typing. */
    cardsVisible(message: RecipeChatMessage): boolean {
        return this.reveal.isSettled(this.messageKey(message));
    }

    /** A reply's recipe cards; older saved messages hold a single `recipe`. */
    recipesOf(message: RecipeChatMessage): Recipe[] | null {
        const recipes = message.recipes ?? (message.recipe ? [message.recipe] : []);
        return recipes.length ? recipes : null;
    }

    /** Compact recipe cards the user opened, by reply and position. */
    private readonly openRecipes = new Set<string>();

    recipeDetailsId(message: RecipeChatMessage, index: number): string {
        return `chat-recipe-${Date.parse(message.createdAt ?? '') || 0}-${index}`;
    }

    isRecipeOpen(message: RecipeChatMessage, index: number): boolean {
        return this.openRecipes.has(this.recipeDetailsId(message, index));
    }

    toggleRecipe(message: RecipeChatMessage, index: number): void {
        const id = this.recipeDetailsId(message, index);
        if (!this.openRecipes.delete(id)) {
            this.openRecipes.add(id);
        }
    }

    /** Starters on an empty chat; otherwise the latest turn's quick replies, once its reply has shown. */
    chips(): string[] {
        const all = this.chatService.messages();
        if (!all.length) {
            return this.starterChips;
        }

        const last = all[all.length - 1];
        const ready = !this.chatService.isTyping() && last.sender !== this.userName() && this.cardsVisible(last);
        return ready ? this.chatService.suggestions() : [];
    }

    onReplyTyped(message: RecipeChatMessage): void {
        this.reveal.markTyped(this.messageKey(message));
    }

    /** Runs outside Angular while a reply types; follows it unless the user scrolled up. */
    onTypingProgress(): void {
        if (this.shouldStickToBottom) {
            this.scrollToBottom();
        }
    }

    parseJson(json: unknown): any {
        if (json == null) {
            return [];
        }

        if (typeof json === 'object') {
            return json;
        }

        try {
            return JSON.parse(String(json));
        } catch (e) {
            return [];
        }
    }

    getTooltipContent(key: any): string {
        const k = String(key).toLowerCase();
        if (k === 'calories') return 'Your total daily energy intake. Balancing this is key to weight management.';
        if (k === 'protein') return 'Building block for muscles and keeps you full. Aim for 0.8g-1g per kg of body weight.';
        if (k === 'carbs') return 'Your body\'s main energy source. Focus on complex carbs like whole grains.';
        if (k === 'fat') return 'Essential for hormone production and vitamin absorption. Pick healthy fats (nuts, avocado).';
        if (k === 'fibre') return 'Aids digestion and regulates blood sugar. Aim for 25-30g per day.';
        if (k === 'sodium') return 'Regulates fluid balance. Excessive intake can raise blood pressure.';
        return '';
    }

    /**
     * Share of the recipe's macro calories (protein and carbs 4 kcal/g, fat 9 kcal/g) for one
     * nutrient, so the three bar segments always add up to 100%. The old version looked for the
     * word "protein"/"fat" inside the value ("42g"), never found it, and drew the whole bar as carbs.
     */
    getMacroPercentage(recipe: Recipe, macro: 'protein' | 'carbs' | 'fat'): number {
        const nutrition = this.parseJson(recipe.nutrition) ?? {};
        const grams = (value: unknown) => {
            const parsed = parseFloat(String(value ?? 0));
            return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
        };
        const kcal = {
            protein: grams(nutrition.Protein) * 4,
            carbs: grams(nutrition.Carbs) * 4,
            fat: grams(nutrition.Fat) * 9
        };
        const total = kcal.protein + kcal.carbs + kcal.fat;
        return total > 0 ? Math.round((kcal[macro] / total) * 1000) / 10 : 0;
    }

    openSaveRecipeModal(recipe: Recipe): void {
        this.recipeToSave = recipe;
        this.savePlanModalOpen = true;
        this.savingRecipe = true;
        this.savePlanDays = [];

        this.mealPlanService.getCurrentPlan().subscribe({
            next: response => {
                this.savingRecipe = false;
                const data = response?.data;
                this.savePlanName = data?.name || 'Weekly Plan';
                this.savePlanWeekStart = MealPlanService.dateOnly(data?.weekStart || new Date().toISOString());
                this.savePlanDays = MealPlanService.toDayPlans(data) ?? this.normalizePlanDays(data);
                this.selectedSaveDayName = this.savePlanDays[0]?.name || '';

                if (!this.savePlanDays.length) {
                    this.toastService.info('Create a meal plan first, then save recipes into it.');
                }
            },
            error: () => {
                this.savingRecipe = false;
                this.toastService.error('Could not load your meal plan.');
            }
        });
    }

    closeSaveRecipeModal(): void {
        this.savePlanModalOpen = false;
        this.savingRecipe = false;
        this.recipeToSave = null;
    }

    saveRecipeToSelectedDay(): void {
        if (!this.recipeToSave || !this.selectedSaveDayName || !this.savePlanDays.length) {
            return;
        }

        const targetDay = this.savePlanDays.find(day => day.name === this.selectedSaveDayName);
        if (!targetDay) {
            this.toastService.error('Choose a meal-plan day first.');
            return;
        }

        targetDay.meals = [
            ...targetDay.meals,
            {
                id: this.createClientId(),
                title: this.recipeToSave.name,
                type: 'Dinner',
                calories: this.getRecipeCalories(this.recipeToSave),
                time: Number(this.recipeToSave.prepTimeMin || 0) + Number(this.recipeToSave.cookTimeMin || 0),
                recipeId: this.recipeToSave.id || null,
                servings: 1
            }
        ];

        this.savingRecipe = true;
        this.mealPlanService.updateDays(this.savePlanName, this.savePlanWeekStart, MealPlanService.toDayInputs(this.savePlanDays)).subscribe({
            next: () => {
                this.savingRecipe = false;
                this.toastService.success('Recipe saved to your meal plan.');
                this.closeSaveRecipeModal();
            },
            error: () => {
                this.savingRecipe = false;
                this.toastService.error('Could not save recipe to meal plan.');
            }
        });
    }

    /** Only the latest stopped reply offers "Send again", and not while a reply is on its way. */
    canRetry(message: RecipeChatMessage): boolean {
        const all = this.chatService.messages();
        return all[all.length - 1] === message && !this.chatService.isTyping();
    }

    retry(): void {
        this.shouldStickToBottom = true;
        this.pendingAutoScroll = true;
        void this.chatService.retryLastMessage(this.userName()).catch(() => undefined);
    }

    confirmAction(actionId: string): void {
        void this.chatService.confirmAction(actionId);
    }

    rejectAction(actionId: string): void {
        void this.chatService.rejectAction(actionId);
    }

    private scrollToBottom(): void {
        const container = this.scrollContainer?.nativeElement as HTMLDivElement | undefined;
        if (!container) {
            return;
        }

        container.scrollTop = container.scrollHeight;
    }

    private normalizePlanDays(data: any): DayPlan[] {
        const parsed = this.parsePlanPayload(data);
        const days = Array.isArray(parsed?.weekDays)
            ? parsed.weekDays
            : Array.isArray(parsed?.days)
                ? parsed.days
                : [];

        return days.map((day: any, index: number) => ({
            name: String(day?.name || day?.day || `Day ${index + 1}`).substring(0, 12),
            meals: Array.isArray(day?.meals)
                ? day.meals.map((meal: any, mealIndex: number) => ({
                    id: String(meal?.id || `${index + 1}-${mealIndex + 1}`),
                    title: meal?.title || meal?.recipeName || meal?.name || 'Meal',
                    type: meal?.type || meal?.mealType || 'Meal',
                    calories: Number(meal?.calories || meal?.caloriesKcal || 0),
                    time: Number(meal?.time || meal?.prepTimeMin || meal?.durationMinutes || 20)
                }))
                : []
        }));
    }

    private parsePlanPayload(data: any): any | null {
        if (!data) {
            return null;
        }

        if (data.weekDays || data.days) {
            return data;
        }

        if (data.planData) {
            try {
                return JSON.parse(String(data.planData).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, ''));
            } catch {
                return null;
            }
        }

        return null;
    }

    private getRecipeCalories(recipe: Recipe): number {
        const nutrition = this.parseJson(recipe.nutrition);
        return Number.parseFloat(String(nutrition?.Calories || 0)) || 0;
    }

    private createClientId(): string {
        if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
            return crypto.randomUUID();
        }

        return `saved-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    }
}
