import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toApiError } from '../../../../core/api/unwrap';
import {
    COACH_SAFETY_NOTE,
    CoachAdjustmentDto,
    CoachPreviewDto,
    CoachService,
    CoachSettingsDto,
    UpdateCoachSettingsRequest
} from '../../../../core/services/coach.service';
import { EntitlementService } from '../../../../core/services/entitlement.service';
import { SeoService } from '../../../../core/services/seo.service';
import { ToastService } from '../../../../core/services/toast.service';
import { CoachReviewCardComponent } from '../../../../shared/components/coach-review-card/coach-review-card.component';
import { StatusChipComponent } from '../../../../shared/components/status-chip/status-chip.component';
import { UpgradePromptComponent } from '../../../../shared/components/upgrade-prompt/upgrade-prompt.component';

interface SettingsForm {
    enabled: boolean;
    mode: string;
    reviewDay: string;
    reviewHourLocal: number;
    goal: string;
    goalWeightKg: number | null;
    /** Always positive in the form; the sign follows the goal when saved. */
    goalRate: number;
    pausedUntil: string;
    healthHold: boolean;
}

@Component({
    selector: 'app-coach-page',
    imports: [FormsModule, DatePipe, CoachReviewCardComponent, StatusChipComponent, UpgradePromptComponent],
    templateUrl: './coach-page.component.html',
    styleUrl: './coach-page.component.css'
})
export class CoachPageComponent implements OnInit {
    private readonly coach = inject(CoachService);
    private readonly entitlementService = inject(EntitlementService);
    private readonly toast = inject(ToastService);
    private readonly seo = inject(SeoService);

    readonly days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    readonly hours = Array.from({ length: 24 }, (_, h) => h);
    readonly safetyNote = COACH_SAFETY_NOTE;

    readonly review = this.coach.weeklyReview;
    readonly settings = signal<CoachSettingsDto | null>(null);
    readonly preview = signal<CoachPreviewDto | null>(null);
    readonly history = signal<CoachAdjustmentDto[] | null>(null);
    readonly previewing = signal(false);
    readonly saving = signal(false);
    readonly error = signal('');
    form: SettingsForm | null = null;

    readonly entitlement = computed(() => this.entitlementService.entitlements()?.adaptiveCoach);
    /** The plan's coach mode; the settings response carries it too, for when entitlements are slow. */
    readonly mode = computed(() => this.entitlementService.entitlements()?.adaptiveCoachMode
        ?? (this.settings()?.planMode as 'preview' | 'suggest' | 'auto_apply' | undefined) ?? 'preview');
    readonly canUseReviews = computed(() => this.mode() !== 'preview');
    readonly canAutoApply = computed(() => this.mode() === 'auto_apply');

    ngOnInit(): void {
        this.seo.setNoIndex();
        this.entitlementService.fetchEntitlements().subscribe({
            next: () => this.loadHistory(),
            error: () => undefined
        });
        this.coach.loadWeeklyReview().subscribe({ error: () => undefined });
        this.coach.getSettings().subscribe({
            next: settings => this.applySettings(settings),
            error: err => this.error.set(toApiError(err, 'Could not load your coach settings.').message)
        });
    }

    runPreview(): void {
        this.previewing.set(true);
        this.coach.preview().subscribe({
            next: preview => {
                this.previewing.set(false);
                this.preview.set(preview);
            },
            error: err => {
                this.previewing.set(false);
                this.toast.error(toApiError(err, 'Could not run the preview.').message);
            }
        });
    }

    save(): void {
        const form = this.form;
        if (!form) return;
        if (form.goalWeightKg != null && (form.goalWeightKg < 30 || form.goalWeightKg > 300)) {
            this.error.set('Goal weight must be between 30 and 300 kg.');
            return;
        }

        const rate = Math.min(1, Math.max(0, Number(form.goalRate) || 0));
        const changes: UpdateCoachSettingsRequest = {
            enabled: form.enabled,
            reviewDay: form.reviewDay,
            reviewHourLocal: Number(form.reviewHourLocal),
            goal: form.goal,
            goalWeightKg: form.goalWeightKg,
            goalRateKgPerWeek: form.goal === 'lose' ? -rate : form.goal === 'gain' ? rate : 0,
            healthHold: form.healthHold,
            ...(form.pausedUntil ? { pausedUntil: form.pausedUntil } : { clearPause: true })
        };
        if (this.canUseReviews()) {
            changes.mode = this.canAutoApply() ? form.mode : 'suggest';
        }

        this.saving.set(true);
        this.error.set('');
        this.coach.updateSettings(changes).subscribe({
            next: settings => {
                this.saving.set(false);
                this.applySettings(settings);
                this.toast.success('Coach settings saved.');
            },
            error: err => {
                this.saving.set(false);
                this.error.set(toApiError(err, 'Could not save your settings.').message);
            }
        });
    }

    onDecided(adjustment: CoachAdjustmentDto): void {
        this.history.update(list => list?.map(item => (item.id === adjustment.id ? adjustment : item)) ?? null);
    }

    statusLabel(status: string): string {
        return CoachService.statusLabel(status);
    }

    deltaLabel(delta: number): string {
        return CoachService.deltaLabel(delta);
    }

    targetsLabel(targets: CoachPreviewDto['suggestedTargets']): string {
        return CoachService.targetsLabel(targets);
    }

    dayLabel(day: string): string {
        return day.charAt(0).toUpperCase() + day.slice(1);
    }

    hourLabel(hour: number): string {
        return `${String(hour).padStart(2, '0')}:00`;
    }

    private loadHistory(): void {
        if (!this.canAutoApply()) return;
        this.coach.adjustments().subscribe({
            next: list => this.history.set(list),
            error: () => this.history.set([])
        });
    }

    private applySettings(settings: CoachSettingsDto): void {
        this.settings.set(settings);
        this.form = {
            enabled: settings.enabled,
            mode: settings.mode || 'suggest',
            reviewDay: (settings.reviewDay || 'monday').toLowerCase(),
            reviewHourLocal: settings.reviewHourLocal,
            goal: settings.goal || 'maintain',
            goalWeightKg: settings.goalWeightKg,
            goalRate: Math.abs(settings.goalRateKgPerWeek || 0.5),
            pausedUntil: settings.pausedUntil ? String(settings.pausedUntil).split('T')[0] : '',
            healthHold: settings.healthHold
        };
    }
}
