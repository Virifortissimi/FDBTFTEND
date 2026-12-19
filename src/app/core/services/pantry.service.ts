import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { unwrap } from '../api/unwrap';
import { pantryAddItem } from '../api/generated/fn/pantry/pantry-add-item';
import { pantryAddItems } from '../api/generated/fn/pantry/pantry-add-items';
import { pantryAdjustItem } from '../api/generated/fn/pantry/pantry-adjust-item';
import { pantryDeleteItem } from '../api/generated/fn/pantry/pantry-delete-item';
import { pantryGetSettings } from '../api/generated/fn/pantry/pantry-get-settings';
import { pantryList } from '../api/generated/fn/pantry/pantry-list';
import { pantryLowToShopping } from '../api/generated/fn/pantry/pantry-low-to-shopping';
import { pantryTransactions } from '../api/generated/fn/pantry/pantry-transactions';
import { pantryUpdateItem } from '../api/generated/fn/pantry/pantry-update-item';
import { pantryUpdateSettings } from '../api/generated/fn/pantry/pantry-update-settings';
import type { AddPantryItemRequest } from '../api/generated/models/add-pantry-item-request';
import type { LowToShoppingResultDto } from '../api/generated/models/low-to-shopping-result-dto';
import type { PantryItemDto } from '../api/generated/models/pantry-item-dto';
import type { PantryListDto } from '../api/generated/models/pantry-list-dto';
import type { PantrySettingsDto } from '../api/generated/models/pantry-settings-dto';
import type { PantryTransactionDto } from '../api/generated/models/pantry-transaction-dto';
import type { UpdatePantryItemRequest } from '../api/generated/models/update-pantry-item-request';
import type { UpdatePantrySettingsRequest } from '../api/generated/models/update-pantry-settings-request';
import { ClientCacheService } from './client-cache.service';
import { ShoppingListService } from './shopping-list.service';

export type { AddPantryItemRequest, PantryItemDto, PantryListDto, PantrySettingsDto, PantryTransactionDto, UpdatePantryItemRequest };

export type PantryFilter = 'all' | 'expiring' | 'low' | 'staples';

export interface PantryCategory {
    name: string;
    items: PantryItemDto[];
}

/** The pantry (api/v1/Pantry): items, the change history, settings and "add low items to the list". */
@Injectable({ providedIn: 'root' })
export class PantryService {
    private readonly api = inject(ApiClient);
    private readonly cache = inject(ClientCacheService);
    private readonly shoppingList = inject(ShoppingListService);

    /** The last list loaded with the "all" filter, for counts and caps. */
    readonly pantry = signal<PantryListDto | null>(null);

    list(filter: PantryFilter = 'all'): Observable<PantryListDto> {
        return this.api.call(pantryList, { filter }).pipe(
            unwrap<PantryListDto>(),
            tap(list => {
                if (filter === 'all') {
                    this.pantry.set(list);
                }
            })
        );
    }

    add(item: AddPantryItemRequest): Observable<PantryItemDto> {
        return this.api.call(pantryAddItem, { body: item }).pipe(unwrap<PantryItemDto>(), tap(() => this.changed()));
    }

    addMany(items: AddPantryItemRequest[]): Observable<PantryItemDto[]> {
        return this.api.call(pantryAddItems, { body: { items, source: 'manual' } }).pipe(unwrap<PantryItemDto[]>(), map(items => items ?? []), tap(() => this.changed()));
    }

    update(id: string, changes: UpdatePantryItemRequest): Observable<PantryItemDto> {
        return this.api.call(pantryUpdateItem, { id, body: changes }).pipe(unwrap<PantryItemDto>(), tap(() => this.changed()));
    }

    /** Adds to (positive) or takes from (negative) an item's amount. Never goes below zero. */
    adjust(id: string, deltaValue: number, unit: string | null): Observable<PantryItemDto> {
        const reason = deltaValue < 0 ? 'used' : 'manual';
        return this.api.call(pantryAdjustItem, { id, body: { deltaValue, unit, reason } }).pipe(unwrap<PantryItemDto>(), tap(() => this.changed()));
    }

    remove(id: string, reason: 'used' | 'discarded'): Observable<string> {
        return this.api.call(pantryDeleteItem, { id, reason }).pipe(unwrap<string>(), tap(() => this.changed()));
    }

    /** Puts every running-low or empty item on the current shopping list. */
    lowToShopping(): Observable<LowToShoppingResultDto> {
        return this.api.call(pantryLowToShopping).pipe(
            unwrap<LowToShoppingResultDto>(),
            tap(result => this.shoppingList.applyServerList(result.shoppingList))
        );
    }

    transactions(take = 100): Observable<PantryTransactionDto[]> {
        return this.api.call(pantryTransactions, { take }).pipe(unwrap<PantryTransactionDto[]>(), map(list => list ?? []));
    }

    getSettings(): Observable<PantrySettingsDto> {
        return this.api.call(pantryGetSettings).pipe(unwrap<PantrySettingsDto>());
    }

    updateSettings(changes: UpdatePantrySettingsRequest): Observable<PantrySettingsDto> {
        return this.api.call(pantryUpdateSettings, { body: changes }).pipe(unwrap<PantrySettingsDto>());
    }

    /** Items grouped by category, categories and items sorted by name. */
    static group(items: PantryItemDto[]): PantryCategory[] {
        const groups = new Map<string, PantryItemDto[]>();
        for (const item of items) {
            const name = item.category?.trim() || 'Other';
            groups.set(name, [...(groups.get(name) ?? []), item]);
        }
        return [...groups.entries()]
            .sort(([a], [b]) => (a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b)))
            .map(([name, list]) => ({ name, items: [...list].sort((x, y) => x.name.localeCompare(y.name)) }));
    }

    /** Plain words for an expiry date, or '' when it is far off or unknown. */
    static expiryLabel(item: Pick<PantryItemDto, 'daysToExpiry' | 'isExpired'>): string {
        const days = item.daysToExpiry;
        if (item.isExpired || (days != null && days < 0)) return 'Expired';
        if (days == null || days > 7) return '';
        if (days === 0) return 'Expires today';
        if (days === 1) return 'Expires tomorrow';
        return `Expires in ${days} days`;
    }

    /** error at a day or less, warning up to three days. The label always carries the meaning too. */
    static expiryTone(item: Pick<PantryItemDto, 'daysToExpiry' | 'isExpired'>): 'error' | 'warning' | 'neutral' {
        const days = item.daysToExpiry;
        if (item.isExpired || (days != null && days <= 1)) return 'error';
        if (days != null && days <= 3) return 'warning';
        return 'neutral';
    }

    /** A sensible − / + step for an item's unit. */
    static stepFor(unit: string | null | undefined): number {
        switch ((unit ?? '').toLowerCase()) {
            case 'g':
            case 'ml': return 100;
            case 'kg':
            case 'l': return 0.5;
            default: return 1;
        }
    }

    private changed(): void {
        this.cache.remove('pantry.list');
        this.cache.remove('meal-plan.current');
    }
}
