import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { unwrap } from '../api/unwrap';
import { coachApply } from '../api/generated/fn/coach/coach-apply';
import { coachGetSettings } from '../api/generated/fn/coach/coach-get-settings';
import { coachGetWeeklyReview } from '../api/generated/fn/coach/coach-get-weekly-review';
import { coachListAdjustments } from '../api/generated/fn/coach/coach-list-adjustments';
import { coachPreview } from '../api/generated/fn/coach/coach-preview';
import { coachReject } from '../api/generated/fn/coach/coach-reject';
import { coachRevert } from '../api/generated/fn/coach/coach-revert';
import { coachUpdateSettings } from '../api/generated/fn/coach/coach-update-settings';
import type { CoachAdjustmentDto } from '../api/generated/models/coach-adjustment-dto';
import type { CoachPreviewDto } from '../api/generated/models/coach-preview-dto';
import type { CoachSettingsDto } from '../api/generated/models/coach-settings-dto';
import type { CoachTargetsDto } from '../api/generated/models/coach-targets-dto';
import type { UpdateCoachSettingsRequest } from '../api/generated/models/update-coach-settings-request';
import { ClientCacheService } from './client-cache.service';

export type { CoachAdjustmentDto, CoachPreviewDto, CoachSettingsDto, CoachTargetsDto, UpdateCoachSettingsRequest };

export type CoachDecision = 'apply' | 'reject' | 'revert';

/** Shown next to every coach suggestion. Matches the server's CoachExplanationWriter.Disclaimer. */
export const COACH_SAFETY_NOTE = 'General guidance, not medical advice. Changes are capped at 150 kcal a week, and your own targets always win over the coach\'s.';

const STATUS_LABELS: Record<string, string> = {
    proposed: 'Suggested',
    applied: 'Applied',
    auto_applied: 'Applied automatically',
    rejected: 'Not applied',
    expired: 'Expired',
    reverted: 'Reverted',
    no_change: 'No change'
};

/** The adaptive coach (api/v1/Coach): the weekly review, decisions, history, settings and a dry-run preview. */
@Injectable({ providedIn: 'root' })
export class CoachService {
    private readonly api = inject(ApiClient);
    private readonly cache = inject(ClientCacheService);

    /** The latest weekly review; null before the first one. undefined until loaded. */
    readonly weeklyReview = signal<CoachAdjustmentDto | null | undefined>(undefined);

    loadWeeklyReview(): Observable<CoachAdjustmentDto | null> {
        return this.api.call(coachGetWeeklyReview).pipe(
            unwrap<CoachAdjustmentDto>(),
            map(review => review ?? null),
            tap(review => this.weeklyReview.set(review))
        );
    }

    adjustments(take = 12): Observable<CoachAdjustmentDto[]> {
        return this.api.call(coachListAdjustments, { take }).pipe(unwrap<CoachAdjustmentDto[]>(), map(list => list ?? []));
    }

    decide(id: string, decision: CoachDecision): Observable<CoachAdjustmentDto> {
        const fn = decision === 'apply' ? coachApply : decision === 'reject' ? coachReject : coachRevert;
        return this.api.call(fn, { id }).pipe(
            unwrap<CoachAdjustmentDto>(),
            tap(adjustment => {
                if (this.weeklyReview()?.id === adjustment.id) {
                    this.weeklyReview.set(adjustment);
                }
                // Targets may have changed.
                this.cache.remove('dashboard.analytics');
                this.cache.remove('nutrition.today');
            })
        );
    }

    getSettings(): Observable<CoachSettingsDto> {
        return this.api.call(coachGetSettings).pipe(unwrap<CoachSettingsDto>());
    }

    updateSettings(changes: UpdateCoachSettingsRequest): Observable<CoachSettingsDto> {
        return this.api.call(coachUpdateSettings, { body: changes }).pipe(unwrap<CoachSettingsDto>());
    }

    preview(): Observable<CoachPreviewDto> {
        return this.api.call(coachPreview).pipe(unwrap<CoachPreviewDto>());
    }

    static statusLabel(status: string): string {
        return STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
    }

    /** "−120 kcal", "+80 kcal" or "No change". */
    static deltaLabel(deltaKcal: number): string {
        if (!deltaKcal) return 'No change';
        return `${deltaKcal > 0 ? '+' : '−'}${Math.abs(deltaKcal).toLocaleString('en-GB')} kcal`;
    }

    static targetsLabel(targets: CoachTargetsDto): string {
        const g = (value: number) => Math.round(value);
        return `${targets.calories.toLocaleString('en-GB')} kcal · ${g(targets.proteinG)} g protein · ${g(targets.carbsG)} g carbs · ${g(targets.fatG)} g fat`;
    }
}
