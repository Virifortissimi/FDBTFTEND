import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../../core/services/auth.service';
import {
  ApiKeyEnvironment,
  CreatedDeveloperKey,
  DeveloperKeysService,
  DeveloperKeysStatus,
  developerKeysErrorMessage,
  isVerificationRequired
} from '../../../../core/services/developer-keys.service';
import { ToastService } from '../../../../core/services/toast.service';

/**
 * Lets a signed-in user get API keys without contacting us: send a code to their
 * email, confirm it, then create and revoke test and live keys.
 */
@Component({
  selector: 'app-api-keys-panel',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './api-keys-panel.component.html'
})
export class ApiKeysPanelComponent {
  private readonly authService = inject(AuthService);
  private readonly keysService = inject(DeveloperKeysService);
  private readonly toastService = inject(ToastService);

  /** The environment selected on the page, used as the default for a new key. */
  readonly mode = input<ApiKeyEnvironment>('test');

  protected readonly authReady = this.authService.initialized;
  protected readonly signedIn = computed(() => !!this.authService.user());

  protected readonly status = signal<DeveloperKeysStatus | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  /** True once a code has been sent and we are waiting for the user to type it. */
  protected readonly codeSent = signal(false);
  protected readonly notice = signal<string | null>(null);

  /** The key just created. Held in memory only, until the user dismisses it. */
  protected readonly createdKey = signal<CreatedDeveloperKey | null>(null);
  protected readonly confirmingRevokeId = signal<string | null>(null);

  protected code = '';
  protected keyName = '';
  protected keyEnvironment: ApiKeyEnvironment = 'test';

  protected readonly verified = computed(() => {
    const until = this.status()?.verifiedUntil;
    return !!this.status()?.verified && !!until && new Date(until).getTime() > Date.now();
  });

  constructor() {
    // Load the keys once we know who is signed in, and clear them on sign-out.
    effect(() => {
      if (!this.authReady()) {
        return;
      }

      if (this.signedIn()) {
        void this.load();
      } else {
        this.status.set(null);
        this.createdKey.set(null);
        this.codeSent.set(false);
      }
    });

    effect(() => {
      this.keyEnvironment = this.mode();
    });
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.status.set(await firstValueFrom(this.keysService.getStatus()));
    } catch (error) {
      this.error.set(developerKeysErrorMessage(error, 'We could not load your API keys. Please try again.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async sendCode(): Promise<void> {
    await this.run(async () => {
      const result = await firstValueFrom(this.keysService.sendCode());
      this.codeSent.set(true);
      this.code = '';
      this.notice.set(result.message);
    }, 'We could not send the code. Please try again.');
  }

  protected async verify(): Promise<void> {
    const code = this.code.replace(/\D/g, '');
    if (code.length !== 6) {
      this.error.set('Enter the six-digit code from the email.');
      return;
    }

    await this.run(async () => {
      await firstValueFrom(this.keysService.verify(code));
      this.codeSent.set(false);
      this.code = '';
      this.notice.set(null);
      await this.load();
    }, 'We could not check that code. Please try again.');
  }

  protected async create(): Promise<void> {
    const name = this.keyName.trim();
    if (name.length < 2) {
      this.error.set('Give the key a name, for example the app it is for.');
      return;
    }

    await this.run(async () => {
      this.createdKey.set(await firstValueFrom(this.keysService.create(name, this.keyEnvironment)));
      this.keyName = '';
      await this.load();
    }, 'We could not create the key. Please try again.');
  }

  protected async revoke(id: string): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.keysService.revoke(id));
      this.confirmingRevokeId.set(null);
      if (this.createdKey()?.record.id === id) {
        this.createdKey.set(null);
      }
      this.toastService.success('Key revoked. It has stopped working.');
      await this.load();
    }, 'We could not revoke the key. Please try again.');
  }

  protected async copyKey(): Promise<void> {
    const key = this.createdKey()?.key;
    if (!key || typeof navigator === 'undefined' || !navigator.clipboard) {
      this.toastService.error('Copying is not available in this browser. Select the key and copy it.');
      return;
    }

    await navigator.clipboard.writeText(key);
    this.toastService.success('API key copied.');
  }

  protected activeCount(keyEnvironment: ApiKeyEnvironment): number {
    return this.status()?.keys.filter(key => key.environment === keyEnvironment).length ?? 0;
  }

  /** Runs one action with the shared busy and error handling. */
  private async run(action: () => Promise<void>, fallback: string): Promise<void> {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      if (isVerificationRequired(error)) {
        // The 30-minute confirmation ran out: go back to the code step.
        this.confirmingRevokeId.set(null);
        await this.load();
      }
      this.error.set(developerKeysErrorMessage(error, fallback));
    } finally {
      this.busy.set(false);
    }
  }
}
