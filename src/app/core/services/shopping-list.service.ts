import { Injectable, signal } from '@angular/core';
import { catchError, defer, Observable, tap, throwError } from 'rxjs';
import { ClientCacheService } from './client-cache.service';
import { ApiClient } from '../api/api-client';
import { shoppingListAddItem } from '../api/generated/fn/shopping-list/shopping-list-add-item';
import { shoppingListComplete } from '../api/generated/fn/shopping-list/shopping-list-complete';
import { shoppingListDeleteItem } from '../api/generated/fn/shopping-list/shopping-list-delete-item';
import { shoppingListGenerate } from '../api/generated/fn/shopping-list/shopping-list-generate';
import { shoppingListGetLatest } from '../api/generated/fn/shopping-list/shopping-list-get-latest';
import { shoppingListSetCategoryChecked } from '../api/generated/fn/shopping-list/shopping-list-set-category-checked';
import { shoppingListToggleItem } from '../api/generated/fn/shopping-list/shopping-list-toggle-item';
import { shoppingListUpdateItem } from '../api/generated/fn/shopping-list/shopping-list-update-item';

export interface ShoppingItem {
    id: string;
    name: string;
    quantity: string;
    category: string;
    isChecked: boolean;
    emoji?: string;
    /** manual | meal_plan | pantry_low | coach | agent */
    source?: string;
    quantityValue?: number | null;
    unit?: string | null;
    pantryCoveredValue?: number | null;
    movedToPantryAt?: string | null;
    /** Names of the planned meals this item is for. */
    forMeals?: string[];
}

/** What checking or un-checking an item did to the pantry. */
export interface ShoppingPantryChange {
    /** added (moved into the pantry) | reversed (taken back out) */
    action: string;
    pantryItemId: string;
    name: string;
    quantityValue: number | null;
    unit: string | null;
}

export interface ShoppingCategory {
    category: string;
    emoji: string;
    items: ShoppingItem[];
}

export interface ShoppingList {
    id: string;
    generatedAt: string;
    /** active | completed | archived */
    status?: string;
    mealPlanId?: string | null;
    items: ShoppingItem[]; // Flat list from API, but we might want to group it
}

@Injectable({
    providedIn: 'root'
})
export class ShoppingListService {
    private readonly latestCacheKey = 'shopping.latest';
    private readonly latestCacheTtlMs = 30 * 60 * 1000;

    currentList = signal<ShoppingList | null>(null);

    constructor(
        private api: ApiClient,
        private cache: ClientCacheService
    ) { }

    getLatest(): Observable<any> {
        const cached = this.cache.get<any>(this.latestCacheKey);
        if (cached?.data?.success) {
            this.currentList.set(this.normalizeList(cached.data.data));
        }

        return this.api.call(shoppingListGetLatest).pipe(
            tap(res => {
                if (res.success) {
                    const normalized = this.normalizeList(res.data);
                    this.currentList.set(normalized);
                    this.cache.set(this.latestCacheKey, { ...res, data: normalized }, this.latestCacheTtlMs);
                }
            })
        );
    }

    generateList(): Observable<any> {
        return this.api.call(shoppingListGenerate).pipe(
            tap(res => {
                if (res.success) this.applyMutationResult(res);
            })
        );
    }

    toggleItem(itemId: string): Observable<any> {
        return this.api.call(shoppingListToggleItem, { itemId }).pipe(
            tap(res => {
                if (res.success) this.applyMutationResult(res);
            })
        );
    }

    setCategoryChecked(category: string, isChecked: boolean): Observable<any> {
        return this.api.call(shoppingListSetCategoryChecked, { body: { category, isChecked } }).pipe(
            tap(res => {
                if (res.success) this.applyMutationResult(res);
            })
        );
    }

    addItem(input: { name: string; quantity: string; category: string }): Observable<any> {
        return defer(() => {
            const previousList = this.currentList();
            const optimisticItem: ShoppingItem = {
                id: `optimistic-${Date.now()}-${Math.random().toString(36).slice(2)}`,
                name: input.name,
                quantity: input.quantity || '1 item',
                category: input.category || 'Other',
                emoji: this.categoryLabel(input.category),
                isChecked: false
            };

            this.setLocalList(this.withAddedItem(previousList, optimisticItem));

            return this.api.call(shoppingListAddItem, { body: input }).pipe(
                tap(res => {
                    if (res.success) this.applyMutationResult(res);
                }),
                catchError(error => {
                    this.setLocalList(previousList);
                    return throwError(() => error);
                })
            );
        });
    }

    updateItem(itemId: string, input: { name: string; quantity: string; category: string; isChecked?: boolean }): Observable<any> {
        return defer(() => {
            const previousList = this.currentList();
            this.updateLocalItem(itemId, {
                name: input.name,
                quantity: input.quantity || '1 item',
                category: input.category || 'Other',
                emoji: this.categoryLabel(input.category),
                isChecked: input.isChecked ?? previousList?.items.find(item => item.id === itemId)?.isChecked ?? false
            });

            return this.api.call(shoppingListUpdateItem, { itemId, body: input }).pipe(
                tap(res => {
                    if (res.success) this.applyMutationResult(res);
                }),
                catchError(error => {
                    this.setLocalList(previousList);
                    return throwError(() => error);
                })
            );
        });
    }

    /** "Finish shopping": moves checked items into the pantry and marks the list completed. */
    complete(): Observable<any> {
        return this.api.call(shoppingListComplete).pipe(
            tap(res => {
                if (res.success) {
                    this.applyMutationResult(res);
                    this.cache.remove('pantry.list');
                }
            })
        );
    }

    /** Shows a list the server returned from another endpoint (accepting a plan, pantry low-to-shopping). */
    applyServerList(data: unknown): void {
        this.applyMutationResult({ success: true, data });
    }

    /** The pantry change a toggle response carries, if any. */
    static pantryChangeOf(res: any): ShoppingPantryChange | null {
        return res?.data?.pantryChange ?? null;
    }

    deleteItem(itemId: string): Observable<any> {
        return this.api.call(shoppingListDeleteItem, { itemId }).pipe(
            tap(res => {
                if (res.success) this.applyMutationResult(res);
            })
        );
    }

    updateLocalItem(itemId: string, changes: Partial<ShoppingItem>): void {
        const list = this.currentList();
        if (!list?.items) return;

        this.setLocalList({
            ...list,
            items: list.items.map((item: ShoppingItem) =>
                item.id === itemId ? { ...item, ...changes } : item
            )
        });
    }

    removeLocalItem(itemId: string): void {
        const list = this.currentList();
        if (!list?.items) return;

        this.setLocalList({
            ...list,
            items: list.items.filter((item: ShoppingItem) => item.id !== itemId)
        });
    }

    private withAddedItem(list: ShoppingList | null, item: ShoppingItem): ShoppingList {
        const baseList = list ?? {
            id: '',
            generatedAt: new Date().toISOString(),
            items: []
        };

        return {
            ...baseList,
            items: [...baseList.items, item]
        };
    }

    private setLocalList(list: ShoppingList | null): void {
        this.currentList.set(list);
        this.cache.set(this.latestCacheKey, { success: true, data: list }, this.latestCacheTtlMs);
        this.cache.remove('dashboard.analytics');
    }

    private applyMutationResult(res: any): void {
        const normalized = this.normalizeList(res.data);
        this.currentList.set(normalized);
        this.cache.set(this.latestCacheKey, { ...res, data: normalized }, this.latestCacheTtlMs);
        this.cache.remove('dashboard.analytics');
    }

    private normalizeList(data: any): ShoppingList | null {
        if (!data) {
            return null;
        }

        const rawItems = Array.isArray(data.items)
            ? data.items
            : Array.isArray(data.categories)
                ? data.categories.flatMap((category: any) =>
                    Array.isArray(category.items)
                        ? category.items.map((item: any) => ({
                            ...item,
                            category: item.category || category.category || category.name || 'Other',
                            emoji: item.emoji || category.emoji
                        }))
                        : []
                )
                : [];

        return {
            id: String(data.id || ''),
            generatedAt: data.generatedAt || data.createdAt || new Date().toISOString(),
            status: data.status ?? 'active',
            mealPlanId: data.mealPlanId ?? null,
            items: rawItems.map((item: any, index: number) => ({
                id: String(item.id || item.itemId || `${data.id || 'shopping'}-${index}`),
                name: String(item.name || item.itemName || 'Unnamed item'),
                quantity: String(item.quantity || item.amount || '1 item'),
                category: String(item.category || 'Other'),
                emoji: item.emoji ? String(item.emoji) : this.categoryLabel(item.category),
                isChecked: Boolean(item.isChecked ?? item.checked),
                source: item.source ?? 'manual',
                quantityValue: item.quantityValue ?? null,
                unit: item.unit ?? null,
                pantryCoveredValue: item.pantryCoveredValue ?? null,
                movedToPantryAt: item.movedToPantryAt ?? null,
                forMeals: Array.isArray(item.forMeals)
                    ? item.forMeals.map(String)
                    : Array.isArray(item.sources)
                        ? [...new Set<string>(item.sources.map((s: any) => s?.mealName).filter(Boolean).map(String))]
                        : []
            }))
        };
    }

    private categoryLabel(category: unknown): string {
        const normalized = String(category || 'Other').toLowerCase();
        if (normalized.includes('produce')) return 'Produce';
        if (normalized.includes('protein') || normalized.includes('meat')) return 'Protein';
        if (normalized.includes('dairy')) return 'Dairy';
        if (normalized.includes('pantry')) return 'Pantry';
        if (normalized.includes('frozen')) return 'Frozen';
        if (normalized.includes('bakery')) return 'Bakery';
        if (normalized.includes('spice')) return 'Spices';
        if (normalized.includes('beverage')) return 'Beverages';
        return 'Other';
    }
}
