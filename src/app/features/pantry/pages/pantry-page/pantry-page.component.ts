import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { RouterLink } from '@angular/router';
import { toApiError } from '../../../../core/api/unwrap';
import { EntitlementService } from '../../../../core/services/entitlement.service';
import {
    AddPantryItemRequest,
    PantryCategory,
    PantryFilter,
    PantryItemDto,
    PantryListDto,
    PantryService,
    PantrySettingsDto,
    PantryTransactionDto
} from '../../../../core/services/pantry.service';
import { SeoService } from '../../../../core/services/seo.service';
import { ToastService } from '../../../../core/services/toast.service';
import { StatusChipComponent } from '../../../../shared/components/status-chip/status-chip.component';
import { UpgradePromptComponent } from '../../../../shared/components/upgrade-prompt/upgrade-prompt.component';

type PantryView = 'items' | 'history' | 'settings';

interface ItemForm {
    name: string;
    quantity: string;
    quantityValue: number | null;
    unit: string;
    expiresOn: string;
    lowThresholdValue: number | null;
    isStaple: boolean;
}

const REASON_LABELS: Record<string, string> = {
    manual: 'Added by you',
    shopping_checkoff: 'From your shopping list',
    meal_cooked: 'Used in a planned meal',
    meal_logged: 'Used in a logged meal',
    expired_discard: 'Thrown away',
    used: 'Used up',
    correction: 'Amount changed',
    undo: 'Undone',
    marketplace_order: 'From an order'
};

@Component({
    selector: 'app-pantry-page',
    imports: [FormsModule, RouterLink, DatePipe, StatusChipComponent, UpgradePromptComponent],
    templateUrl: './pantry-page.component.html',
    styleUrl: './pantry-page.component.css'
})
export class PantryPageComponent implements OnInit {
    private readonly pantryService = inject(PantryService);
    private readonly entitlementService = inject(EntitlementService);
    private readonly toast = inject(ToastService);
    private readonly seo = inject(SeoService);

    readonly units = ['', 'g', 'kg', 'ml', 'l', 'piece', 'bunch', 'tin', 'pack', 'cup'];
    readonly quantityPresets = ['500 g', '1 kg', '1 l', '6 pieces', '1 bunch', '1 pack'];
    readonly filters: { key: PantryFilter; label: string }[] = [
        { key: 'all', label: 'All' },
        { key: 'expiring', label: 'Expiring' },
        { key: 'low', label: 'Running low' },
        { key: 'staples', label: 'Staples' }
    ];

    readonly view = signal<PantryView>('items');
    readonly filter = signal<PantryFilter>('all');
    readonly list = signal<PantryListDto | null>(null);
    readonly loading = signal(true);
    readonly loadError = signal('');
    readonly busyId = signal<string | null>(null);
    readonly saving = signal(false);
    readonly formError = signal('');
    readonly transactions = signal<PantryTransactionDto[] | null>(null);
    readonly settings = signal<PantrySettingsDto | null>(null);

    /** 'add' | 'bulk' | an item being edited | null */
    readonly dialog = signal<'add' | 'bulk' | PantryItemDto | null>(null);
    form: ItemForm = PantryPageComponent.emptyForm();
    bulkText = '';

    readonly summary = computed(() => this.pantryService.pantry() ?? this.list());
    readonly categories = computed<PantryCategory[]>(() => PantryService.group(this.list()?.items ?? []));
    readonly readOnly = computed(() => !!this.summary()?.readOnly);
    readonly atLimit = computed(() => {
        const s = this.summary();
        return !!s && s.itemLimit != null && s.itemCount >= s.itemLimit;
    });
    readonly inventoryMessage = computed(() => this.entitlementService.entitlements()?.pantryInventory.message ?? '');
    readonly alertsEntitlement = computed(() => this.entitlementService.entitlements()?.pantryAlerts);
    readonly pantryPlanningEntitlement = computed(() => this.entitlementService.entitlements()?.pantryAwarePlanning);
    readonly itemNames = computed(() => new Map((this.pantryService.pantry()?.items ?? []).map(item => [item.id, item.name])));

    ngOnInit(): void {
        this.seo.setNoIndex();
        this.entitlementService.fetchEntitlements().subscribe({ error: () => undefined });
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.loadError.set('');
        const filter = this.filter();
        this.pantryService.list(filter).subscribe({
            next: list => {
                this.list.set(list);
                this.loading.set(false);
            },
            error: err => {
                this.loadError.set(toApiError(err, 'Could not load your pantry.').message);
                this.loading.set(false);
            }
        });
        if (filter !== 'all' && !this.pantryService.pantry()) {
            this.pantryService.list('all').subscribe({ error: () => undefined });
        }
    }

    setFilter(filter: PantryFilter): void {
        if (this.filter() !== filter) {
            this.filter.set(filter);
            this.load();
        }
    }

    setView(view: PantryView): void {
        this.view.set(view);
        if (view === 'history' && !this.transactions()) {
            this.pantryService.transactions().subscribe({
                next: list => this.transactions.set(list),
                error: err => {
                    this.transactions.set([]);
                    this.toast.error(toApiError(err, 'Could not load the history.').message);
                }
            });
        }
        if (view === 'settings' && !this.settings()) {
            this.pantryService.getSettings().subscribe({
                next: settings => this.settings.set(settings),
                error: err => this.toast.error(toApiError(err, 'Could not load pantry settings.').message)
            });
        }
    }

    filterCount(filter: PantryFilter): number | null {
        const s = this.summary();
        if (!s) return null;
        if (filter === 'expiring') return s.expiringCount + s.expiredCount;
        if (filter === 'low') return s.lowCount;
        return null;
    }

    expiryLabel(item: PantryItemDto): string {
        return PantryService.expiryLabel(item);
    }

    expiryTone(item: PantryItemDto) {
        return PantryService.expiryTone(item);
    }

    // ── Add, edit, bulk ──────────────────────────────────────────────

    openAdd(): void {
        if (this.readOnly() || this.atLimit()) return;
        this.form = PantryPageComponent.emptyForm();
        this.formError.set('');
        this.dialog.set('add');
    }

    openBulk(): void {
        if (this.readOnly() || this.atLimit()) return;
        this.bulkText = '';
        this.formError.set('');
        this.dialog.set('bulk');
    }

    openEdit(item: PantryItemDto): void {
        if (this.readOnly()) return;
        this.form = {
            name: item.name,
            quantity: '',
            quantityValue: item.quantityValue,
            unit: item.unit ?? '',
            expiresOn: item.expiresOn ?? '',
            lowThresholdValue: item.lowThresholdValue,
            isStaple: item.isStaple
        };
        this.formError.set('');
        this.dialog.set(item);
    }

    editingItem(): PantryItemDto | null {
        const d = this.dialog();
        return d && typeof d === 'object' ? d : null;
    }

    closeDialog(): void {
        if (!this.saving()) this.dialog.set(null);
    }

    saveAdd(): void {
        const name = this.form.name.trim();
        if (!name) {
            this.formError.set('Give the item a name.');
            return;
        }
        const request: AddPantryItemRequest = {
            name,
            quantity: this.form.quantity.trim() || null,
            expiresOn: this.form.expiresOn || null,
            isStaple: this.form.isStaple
        };
        this.submit(this.pantryService.add(request), `${name} added.`);
    }

    saveBulk(): void {
        const items = PantryPageComponent.parseBulk(this.bulkText);
        if (!items.length) {
            this.formError.set('Write one item per line.');
            return;
        }
        if (items.length > 100) {
            this.formError.set('Add up to 100 items at a time.');
            return;
        }
        this.submit(this.pantryService.addMany(items), `${items.length} item${items.length === 1 ? '' : 's'} added.`);
    }

    saveEdit(): void {
        const item = this.editingItem();
        if (!item) return;
        const amount = this.form.quantityValue;
        if (amount != null && (amount < 0 || amount > 100000)) {
            this.formError.set('Enter an amount between 0 and 100,000.');
            return;
        }
        this.submit(this.pantryService.update(item.id, {
            quantityValue: amount,
            unit: this.form.unit || null,
            expiresOn: this.form.expiresOn || null,
            clearExpiry: !this.form.expiresOn && !!item.expiresOn,
            lowThresholdValue: this.form.lowThresholdValue,
            isStaple: this.form.isStaple
        }), `${item.name} updated.`);
    }

    private submit(request: Observable<unknown>, message: string): void {
        this.saving.set(true);
        this.formError.set('');
        request.subscribe({
            next: () => {
                this.saving.set(false);
                this.dialog.set(null);
                this.toast.success(message);
                this.reload();
            },
            error: (err: unknown) => {
                this.saving.set(false);
                this.formError.set(toApiError(err, 'Could not save. Try again.').message);
            }
        });
    }

    // ── Row actions ──────────────────────────────────────────────────

    adjust(item: PantryItemDto, direction: 1 | -1): void {
        if (this.readOnly() || this.busyId()) return;
        this.busyId.set(item.id);
        this.pantryService.adjust(item.id, direction * PantryService.stepFor(item.unit), item.unit).subscribe({
            next: updated => {
                this.busyId.set(null);
                this.replaceItem(updated);
            },
            error: err => {
                this.busyId.set(null);
                this.toast.error(toApiError(err, 'Could not change the amount.').message);
            }
        });
    }

    remove(item: PantryItemDto, reason: 'used' | 'discarded'): void {
        if (this.busyId()) return;
        this.busyId.set(item.id);
        this.pantryService.remove(item.id, reason).subscribe({
            next: () => {
                this.busyId.set(null);
                this.toast.success(reason === 'used' ? `${item.name} used up.` : `${item.name} thrown away.`);
                this.reload();
            },
            error: err => {
                this.busyId.set(null);
                this.toast.error(toApiError(err, 'Could not remove the item.').message);
            }
        });
    }

    lowToShopping(): void {
        if (this.busyId()) return;
        this.busyId.set('low');
        this.pantryService.lowToShopping().subscribe({
            next: result => {
                this.busyId.set(null);
                this.toast.success(result.added
                    ? `Added to your shopping list: ${result.addedNames.slice(0, 4).join(', ')}${result.added > 4 ? '…' : ''}.`
                    : 'Those items are already on your shopping list.');
            },
            error: err => {
                this.busyId.set(null);
                this.toast.error(toApiError(err, 'Could not update your shopping list.').message);
            }
        });
    }

    // ── Settings ─────────────────────────────────────────────────────

    saveSetting(changes: Partial<PantrySettingsDto>): void {
        const previous = this.settings();
        if (previous) this.settings.set({ ...previous, ...changes });
        this.pantryService.updateSettings(changes).subscribe({
            next: settings => this.settings.set(settings),
            error: err => {
                this.settings.set(previous);
                this.toast.error(toApiError(err, 'Could not save the setting.').message);
            }
        });
    }

    setAlertDays(raw: unknown): void {
        const days = Math.round(Number(raw));
        if (Number.isFinite(days) && days >= 0 && days <= 14) {
            this.saveSetting({ expiryAlertDays: days });
        }
    }

    // ── History ──────────────────────────────────────────────────────

    reasonLabel(reason: string): string {
        return REASON_LABELS[reason] ?? reason.replace(/_/g, ' ');
    }

    transactionName(tx: PantryTransactionDto): string {
        return this.itemNames().get(tx.pantryItemId)
            ?? tx.ingredientKey.replace(/^raw:/, '').replace(/[_-]/g, ' ');
    }

    formatDelta(tx: PantryTransactionDto): string {
        const sign = tx.deltaValue > 0 ? '+' : tx.deltaValue < 0 ? '−' : '';
        const amount = Math.round(Math.abs(tx.deltaValue) * 100) / 100;
        return `${sign}${amount}${tx.unit ? ' ' + tx.unit : ''}`;
    }

    private replaceItem(updated: PantryItemDto): void {
        const list = this.list();
        if (list) {
            this.list.set({ ...list, items: list.items.map(item => (item.id === updated.id ? updated : item)) });
        }
    }

    private reload(): void {
        this.transactions.set(null);
        this.load();
        if (this.filter() !== 'all') {
            this.pantryService.list('all').subscribe({ error: () => undefined });
        }
    }

    /** "Rice, 2 kg" per line; the amount after the first comma is optional. */
    static parseBulk(text: string): AddPantryItemRequest[] {
        return text.split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean)
            .map(line => {
                const comma = line.indexOf(',');
                const name = (comma >= 0 ? line.slice(0, comma) : line).trim();
                const quantity = comma >= 0 ? line.slice(comma + 1).trim() : '';
                return { name, quantity: quantity || null };
            })
            .filter(item => item.name.length > 0);
    }

    private static emptyForm(): ItemForm {
        return { name: '', quantity: '', quantityValue: null, unit: '', expiresOn: '', lowThresholdValue: null, isStaple: false };
    }
}
