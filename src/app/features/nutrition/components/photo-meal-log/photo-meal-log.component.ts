import { Component, EventEmitter, OnDestroy, Output, computed, inject, signal } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { NutritionService } from '../../../../core/services/nutrition.service';
import { ToastService } from '../../../../core/services/toast.service';

interface EstimateItem {
    name: string;
    portionDescription: string;
    estimatedGrams: number | null;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    confidence: string;
    possibleAllergens: string[];
    flags: string[];
}

interface PhotoEstimate {
    estimateId: string;
    items: EstimateItem[];
    totals: { calories: number; proteinG: number; carbsG: number; fatG: number };
    confidence: string;
    warnings: string[];
    notes: string | null;
}

type Step = 'consent' | 'pick' | 'uploading' | 'review' | 'error';

/**
 * Photo meal logging: pick or take a photo, resize it in the browser, get an itemised AI estimate,
 * edit it, then log it. The photo is never stored by FoodBot; the estimate must always be confirmed.
 */
@Component({
    selector: 'app-photo-meal-log',
    imports: [CommonModule, FormsModule, DecimalPipe, RouterLink],
    templateUrl: './photo-meal-log.component.html',
    styleUrl: './photo-meal-log.component.css'
})
export class PhotoMealLogComponent implements OnDestroy {
    private static readonly CONSENT_KEY = 'foodbot.photo-log.consent.v1';
    private static readonly MAX_LONG_EDGE = 1280;
    private static readonly MAX_BYTES = 4_000_000;

    @Output() close = new EventEmitter<void>();
    @Output() logged = new EventEmitter<void>();

    private nutritionService = inject(NutritionService);
    private toastService = inject(ToastService);
    private upload?: Subscription;

    readonly mealTypes = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
    step = signal<Step>(this.hasConsent() ? 'pick' : 'consent');
    progress = signal(0);
    errorMessage = signal('');
    showUpgrade = signal(false);
    estimate = signal<PhotoEstimate | null>(null);
    items = signal<EstimateItem[]>([]);
    mealType = this.defaultMealType();
    logging = signal(false);

    readonly totals = computed(() => this.items().reduce((sum, item) => ({
        calories: sum.calories + (Number(item.calories) || 0),
        proteinG: sum.proteinG + (Number(item.proteinG) || 0),
        carbsG: sum.carbsG + (Number(item.carbsG) || 0),
        fatG: sum.fatG + (Number(item.fatG) || 0)
    }), { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }));

    acceptConsent(): void {
        try {
            localStorage.setItem(PhotoMealLogComponent.CONSENT_KEY, 'yes');
        } catch {
            // Storage unavailable: ask again next time.
        }
        this.step.set('pick');
    }

    async onFileSelected(event: Event): Promise<void> {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (!file) {
            return;
        }

        if (!file.type.startsWith('image/')) {
            this.fail('Choose a photo (JPEG, PNG or WebP).');
            return;
        }

        let blob: Blob;
        try {
            blob = await this.resize(file);
        } catch {
            this.fail('This photo could not be read. HEIC photos may need to be shared as JPEG.');
            return;
        }

        if (blob.size > PhotoMealLogComponent.MAX_BYTES) {
            this.fail('This photo is too large. Try a smaller one.');
            return;
        }

        this.step.set('uploading');
        this.progress.set(0);
        this.upload = this.nutritionService.estimatePhoto(blob).subscribe({
            next: event => {
                if (event.type === HttpEventType.UploadProgress && event.total) {
                    this.progress.set(Math.round((event.loaded / event.total) * 100));
                } else if (event.type === HttpEventType.Response) {
                    const estimate = event.body?.data as PhotoEstimate | undefined;
                    if (!estimate?.items?.length) {
                        this.fail('FoodBot could not find food in this photo.');
                        return;
                    }

                    this.estimate.set(estimate);
                    this.items.set(estimate.items.map(item => ({ ...item })));
                    this.step.set('review');
                }
            },
            error: (error: HttpErrorResponse) => this.handleError(error)
        });
    }

    cancelUpload(): void {
        this.upload?.unsubscribe();
        this.step.set('pick');
    }

    removeItem(index: number): void {
        this.items.update(items => items.filter((_, i) => i !== index));
    }

    touch(): void {
        this.items.update(items => [...items]);
    }

    logMeal(): void {
        const estimate = this.estimate();
        const items = this.items().filter(item => item.name?.trim());
        if (!estimate || items.length === 0 || this.logging()) {
            return;
        }

        const totals = this.totals();
        const name = items.map(item => item.name.trim()).join(', ').substring(0, 160);
        this.logging.set(true);
        this.nutritionService.logPhotoMeal({
            name,
            type: this.mealType,
            calories: Math.round(totals.calories),
            protein: Math.round(totals.proteinG),
            carbs: Math.round(totals.carbsG),
            fat: Math.round(totals.fatG)
        }, estimate.estimateId).subscribe({
            next: () => {
                this.logging.set(false);
                this.toastService.success('Meal logged from your photo.');
                this.logged.emit();
                this.close.emit();
            },
            error: (error: HttpErrorResponse) => {
                this.logging.set(false);
                this.toastService.error(error?.error?.errors?.[0] || 'Could not log the meal. Please try again.');
            }
        });
    }

    retry(): void {
        this.errorMessage.set('');
        this.showUpgrade.set(false);
        this.step.set('pick');
    }

    ngOnDestroy(): void {
        this.upload?.unsubscribe();
    }

    private handleError(error: HttpErrorResponse): void {
        const serverMessage = error?.error?.errors?.[0] || error?.error?.message;
        switch (error.status) {
            case 422:
                this.fail(serverMessage || "That doesn't look like food. Try a clearer photo of your plate.");
                break;
            case 413:
                this.fail('This photo is too large. Try a smaller one.');
                break;
            case 403:
                this.showUpgrade.set(true);
                this.fail(serverMessage || "You've used today's photo estimates.");
                break;
            case 404:
                this.fail('Photo logging is not available yet.');
                break;
            case 429:
                this.fail(serverMessage || 'Too many photos in a short time. Please wait a moment.');
                break;
            default:
                this.fail(serverMessage || 'The AI service is not answering right now. Please try again, or log the meal by hand.');
        }
    }

    private fail(message: string): void {
        this.errorMessage.set(message);
        this.step.set('error');
    }

    /** Resizes to a 1280 px long edge and re-encodes as JPEG, which also drops EXIF/GPS data. */
    private async resize(file: File): Promise<Blob> {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
        const scale = Math.min(1, PhotoMealLogComponent.MAX_LONG_EDGE / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();

        return await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('encode failed')), 'image/jpeg', 0.8));
    }

    private hasConsent(): boolean {
        try {
            return localStorage.getItem(PhotoMealLogComponent.CONSENT_KEY) === 'yes';
        } catch {
            return false;
        }
    }

    private defaultMealType(): string {
        const hour = new Date().getHours();
        return hour < 11 ? 'Breakfast' : hour < 16 ? 'Lunch' : hour < 21 ? 'Dinner' : 'Snack';
    }
}
