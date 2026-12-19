import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpEvent } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { catchError, defer, Observable, tap, throwError } from 'rxjs';
import { ClientCacheService } from './client-cache.service';
import { ApiClient } from '../api/api-client';
import { nutritionConnectStrava } from '../api/generated/fn/nutrition/nutrition-connect-strava';
import { nutritionDeleteMeal } from '../api/generated/fn/nutrition/nutrition-delete-meal';
import { nutritionDisconnectStrava } from '../api/generated/fn/nutrition/nutrition-disconnect-strava';
import { nutritionGetStravaConnectUrl } from '../api/generated/fn/nutrition/nutrition-get-strava-connect-url';
import { nutritionGetToday } from '../api/generated/fn/nutrition/nutrition-get-today';
import { nutritionImportStravaActivities } from '../api/generated/fn/nutrition/nutrition-import-strava-activities';
import { nutritionLogExercise } from '../api/generated/fn/nutrition/nutrition-log-exercise';
import { nutritionLogMeal } from '../api/generated/fn/nutrition/nutrition-log-meal';
import { nutritionLogWater } from '../api/generated/fn/nutrition/nutrition-log-water';
import { nutritionUpdateGoals } from '../api/generated/fn/nutrition/nutrition-update-goals';

export interface NutritionLog {
    id: string;
    name: string;
    type: string;
    time: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    amountMl?: number;
    durationMin?: number;
    caloriesBurned?: number;
    source?: string;
}

export interface NutritionGoals {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
}

export interface StravaStatus {
    isConnected: boolean;
    athleteName?: string | null;
    athleteUsername?: string | null;
    lastSyncedAt?: string | null;
    accessTokenExpiresAt?: string | null;
}

@Injectable({
    providedIn: 'root'
})
export class NutritionService {
    private apiUrl = `${environment.apiUrl}/nutrition`;
    private readonly todayCacheKey = 'nutrition.today';
    private readonly todayCacheTtlMs = 2 * 60 * 1000;

    todayLogs = signal<NutritionLog[]>([]);
    goals = signal<NutritionGoals | null>(null);
    stravaStatus = signal<StravaStatus | null>(null);

    constructor(
        private http: HttpClient,
        private cache: ClientCacheService,
        private api: ApiClient
    ) { }

    getTodayData(): Observable<any> {
        const cached = this.cache.get<any>(this.todayCacheKey);
        if (cached?.data?.success) {
            this.applyTodayResponse(cached.data);
        }

        return this.api.call(nutritionGetToday).pipe(
            tap(res => {
                if (res.success) {
                    this.cache.set(this.todayCacheKey, res, this.todayCacheTtlMs);
                    this.applyTodayResponse(res);
                }
            })
        );
    }

    logMeal(meal: Omit<NutritionLog, 'id' | 'time'>): Observable<any> {
        return this.optimisticMutation(
            logs => [{ ...meal, id: this.optimisticId(), time: new Date().toISOString(), source: 'manual' }, ...logs],
            () => this.api.call(nutritionLogMeal, { body: meal })
        );
    }

    /** Logs a meal confirmed from a photo estimate. The estimate id is the idempotency key, so retries never double-log. */
    logPhotoMeal(meal: { name: string; type: string; calories: number; protein: number; carbs: number; fat: number }, estimateId: string): Observable<any> {
        const idempotencyKey = `photo:${estimateId}`;
        const body = { ...meal, source: 'photo_ai', estimateId, idempotencyKey };
        return this.optimisticMutation(
            logs => [{ ...meal, id: this.optimisticId(), time: new Date().toISOString(), source: 'photo_ai' }, ...logs],
            () => this.api.call(nutritionLogMeal, { body, 'Idempotency-Key': idempotencyKey })
        );
    }

    /** Uploads a (client-resized) meal photo for an itemised estimate. Emits upload progress events. */
    estimatePhoto(photo: Blob): Observable<HttpEvent<any>> {
        const form = new FormData();
        form.append('photo', photo, 'meal.jpg');
        return this.http.post<any>(`${this.apiUrl}/photo-estimate`, form, { reportProgress: true, observe: 'events' });
    }

    logWater(input: { amountMl: number; loggedAt?: string | null }): Observable<any> {
        return this.optimisticMutation(
            logs => [{
                id: this.optimisticId(),
                name: 'Water',
                type: 'water',
                time: input.loggedAt || new Date().toISOString(),
                calories: 0,
                protein: 0,
                carbs: 0,
                fat: 0,
                amountMl: input.amountMl,
                durationMin: 0,
                caloriesBurned: 0,
                source: 'manual'
            }, ...logs],
            () => this.api.call(nutritionLogWater, { body: input })
        );
    }

    logExercise(exercise: { activity: string; durationMin: number; caloriesBurned?: number | null }): Observable<any> {
        return this.optimisticMutation(
            logs => [{
                id: this.optimisticId(),
                name: exercise.activity,
                type: 'exercise',
                time: new Date().toISOString(),
                calories: 0,
                protein: 0,
                carbs: 0,
                fat: 0,
                amountMl: 0,
                durationMin: exercise.durationMin,
                caloriesBurned: exercise.caloriesBurned ?? 0,
                source: 'manual'
            }, ...logs],
            () => this.api.call(nutritionLogExercise, { body: { ...exercise, caloriesBurned: exercise.caloriesBurned ?? null } })
        );
    }

    deleteLog(id: string): Observable<any> {
        return this.optimisticMutation(
            logs => logs.filter(log => log.id !== id),
            () => this.api.call(nutritionDeleteMeal, { id })
        );
    }

    updateGoals(goals: NutritionGoals): Observable<any> {
        return this.api.call(nutritionUpdateGoals, { body: goals }).pipe(
            tap(res => {
                if (res.success) {
                    this.goals.set({
                        calories: Number(res.data.calories ?? res.data.calorieTarget ?? goals.calories),
                        protein: Number(res.data.protein ?? res.data.proteinTargetG ?? goals.protein),
                        carbs: Number(res.data.carbs ?? res.data.carbTargetG ?? goals.carbs),
                        fat: Number(res.data.fat ?? res.data.fatTargetG ?? goals.fat)
                    });
                    this.cache.remove(this.todayCacheKey);
                    this.cache.remove('dashboard.analytics');
                }
            })
        );
    }

    getStravaConnectUrl(): Observable<any> {
        return this.api.call(nutritionGetStravaConnectUrl);
    }

    connectStrava(code: string, state: string | null): Observable<any> {
        return this.api.call(nutritionConnectStrava, { body: { code, state } }).pipe(
            tap(res => {
                if (res.success) {
                    this.stravaStatus.set(res.data ?? null);
                }
            })
        );
    }

    importStrava(daysBack = 14): Observable<any> {
        return this.api.call(nutritionImportStravaActivities, { body: { daysBack } }).pipe(
            tap(res => {
                if (res.success) {
                    this.invalidateAndRefreshToday();
                }
            })
        );
    }

    disconnectStrava(): Observable<any> {
        return this.api.call(nutritionDisconnectStrava).pipe(
            tap(res => {
                if (res.success) {
                    this.stravaStatus.set({ isConnected: false });
                }
            })
        );
    }

    private invalidateAndRefreshToday(): void {
        this.cache.remove(this.todayCacheKey);
        this.cache.remove('dashboard.analytics');
        this.getTodayData().subscribe();
    }

    private optimisticMutation(
        update: (logs: NutritionLog[]) => NutritionLog[],
        request: () => Observable<any>
    ): Observable<any> {
        return defer(() => {
            const previousLogs = this.todayLogs();
            this.todayLogs.set(update(previousLogs));
            this.persistCurrentTodayState();

            return request().pipe(
                tap(res => {
                    if (res.success) {
                        this.invalidateAndRefreshToday();
                    }
                }),
                catchError(error => {
                    this.todayLogs.set(previousLogs);
                    this.persistCurrentTodayState();
                    return throwError(() => error);
                })
            );
        });
    }

    private persistCurrentTodayState(): void {
        this.cache.set(this.todayCacheKey, {
            success: true,
            data: {
                entries: this.todayLogs(),
                goals: this.goals(),
                strava: this.stravaStatus()
            }
        }, this.todayCacheTtlMs);
        this.cache.remove('dashboard.analytics');
    }

    private optimisticId(): string {
        return `optimistic-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }

    private applyTodayResponse(res: any): void {
        const entries = (res.data.entries || []).map((entry: any) => ({
            id: entry.id,
            name: entry.name ?? entry.data?.recipeName ?? 'Meal',
            type: entry.type ?? entry.logType ?? 'Meal',
            time: entry.time ?? entry.loggedDate ?? new Date().toISOString(),
            calories: Number(entry.calories ?? entry.data?.calories ?? 0),
            protein: Number(entry.protein ?? entry.data?.proteinG ?? 0),
            carbs: Number(entry.carbs ?? entry.data?.carbsG ?? 0),
            fat: Number(entry.fat ?? entry.data?.fatG ?? 0),
            amountMl: Number(entry.amountMl ?? entry.data?.amountMl ?? 0),
            durationMin: Number(entry.durationMin ?? entry.data?.durationMin ?? 0),
            caloriesBurned: Number(entry.caloriesBurned ?? entry.data?.caloriesBurned ?? 0),
            source: entry.source ?? 'manual'
        }));

        const goals = res.data.goals
            ? {
                calories: Number(res.data.goals.calories ?? res.data.goals.calorieTarget ?? 0),
                protein: Number(res.data.goals.protein ?? res.data.goals.proteinTargetG ?? 0),
                carbs: Number(res.data.goals.carbs ?? res.data.goals.carbTargetG ?? 0),
                fat: Number(res.data.goals.fat ?? res.data.goals.fatTargetG ?? 0)
            }
            : null;

        this.todayLogs.set(entries);
        this.goals.set(goals);
        this.stravaStatus.set(res.data.strava ?? null);
    }
}
