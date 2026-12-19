import { PantryItemDto } from '../app/core/services/pantry.service';

/** A pantry item for tests; override what the test cares about. */
export function pantryItem(overrides: Partial<PantryItemDto> = {}): PantryItemDto {
    return {
        id: 'p1', ingredientKey: 'rice', name: 'Rice', category: 'Grains', emoji: '', quantityValue: 2, unit: 'kg', dimension: 'mass',
        quantity: '2 kg', expiresOn: null, openedOn: null, lowThresholdValue: null, isStaple: false, confidence: 'exact', source: 'manual',
        daysToExpiry: null, isExpired: false, isExpiringSoon: false, isLow: false, updatedAt: '2026-12-19T00:00:00Z', ...overrides
    };
}
