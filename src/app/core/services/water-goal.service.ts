import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { nutritionGetWaterGoal } from '../api/generated/fn/nutrition/nutrition-get-water-goal';
import { nutritionUpdateWaterGoal } from '../api/generated/fn/nutrition/nutrition-update-water-goal';
import { WaterGoalDto } from '../api/generated/models/water-goal-dto';
import { unwrap } from '../api/unwrap';
import { ClientCacheService } from './client-cache.service';

export type WaterGoal = WaterGoalDto;

/** Bounds the server accepts for a target the user sets (WaterTargets.MinCustomMl / MaxCustomMl). */
export const WATER_GOAL_MIN_ML = 500;
export const WATER_GOAL_MAX_ML = 8000;

/** The daily water target from the API: set by the user, or calculated from their weight. */
@Injectable({ providedIn: 'root' })
export class WaterGoalService {
    private readonly api = inject(ApiClient);
    private readonly cache = inject(ClientCacheService);

    readonly goal = signal<WaterGoal | null>(null);

    load(): Observable<WaterGoal> {
        return this.api.call(nutritionGetWaterGoal).pipe(
            unwrap<WaterGoal>(),
            tap(goal => this.goal.set(goal))
        );
    }

    /** Sets a target in ml, or `null` to go back to the calculated one. */
    update(waterMl: number | null): Observable<WaterGoal> {
        return this.api.call(nutritionUpdateWaterGoal, { body: { waterMl } }).pipe(
            unwrap<WaterGoal>(),
            tap(goal => {
                this.goal.set(goal);
                this.cache.remove('dashboard.analytics');
                this.cache.remove('nutrition.today');
            })
        );
    }

    static sourceLabel(source: string | null | undefined): string {
        switch (source) {
            case 'custom': return 'Set by you';
            case 'weight': return 'Calculated from your weight';
            default: return 'Standard target. Add your weight to personalise it.';
        }
    }

    static litres(ml: number | null | undefined): string {
        const value = Math.max(0, Number(ml) || 0) / 1000;
        return `${value.toFixed(value >= 10 ? 0 : 1)} L`;
    }
}
