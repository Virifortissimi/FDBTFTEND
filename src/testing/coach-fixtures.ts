import { CoachAdjustmentDto } from '../app/core/services/coach.service';

const targets = (calories: number) => ({ calories, proteinG: 130, carbsG: 200, fatG: 60 });

/** A coach review for tests; override what the test cares about. */
export function coachAdjustment(overrides: Partial<CoachAdjustmentDto> = {}): CoachAdjustmentDto {
    return {
        id: 'a1', weekStart: '2026-12-14', status: 'proposed',
        previousTargets: targets(2000), newTargets: targets(1880), deltaKcal: -120,
        reasonCodes: ['LOSING_TOO_SLOW'],
        explanation: 'You averaged 1,840 kcal on 6 logged days. We suggest lowering your target by 120 kcal to 1,880.',
        explanationSource: 'template',
        inputs: {
            loggedDays: 6, mealsPerDay: 3, averageLoggedKcal: 1840, weightEntries: 3, currentWeightKg: 80, weightTrendKgPerWeek: -0.2,
            goalRateKgPerWeek: -0.5, goal: 'lose', exerciseKcalThisWeek: 900, exerciseKcalChangePerWeek: null, planAdherencePct: null,
            formulaTdee: 2300, estimatedTdee: 2250
        },
        createdAt: '2026-12-14T08:00:00Z', decidedAt: null, decidedBy: null, expiresAt: '2026-12-21T08:00:00Z',
        canApply: true, canRevert: false, ...overrides
    };
}
