import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, signal } from '@angular/core';
import { AiCoachMessage, AiCoachService } from '../../services/ai-coach.service';
import { ToastService } from '../../services/toast.service';
import { TypewriterComponent } from '../../../shared/components/typewriter/typewriter.component';
import { ChatRevealTracker, isNearBottom } from '../../../shared/components/typewriter/typewriter';

const GREETING = 'Hi, I am your FoodBot AI Coach. Ask me about meals, macros, healthy swaps, cravings, or building better routines.';

/**
 * The floating AI coach window. The app shell loads it with `@defer` the first time the coach is
 * opened, so the chat code, typewriter and coach service stay out of the initial bundle. It stays
 * mounted after that, so the conversation survives closing and reopening the window.
 */
@Component({
    selector: 'app-coach-modal',
    imports: [CommonModule, TypewriterComponent],
    templateUrl: './coach-modal.component.html',
    styleUrl: './coach-modal.component.css'
})
export class CoachModalComponent {
  @Output() readonly closed = new EventEmitter<void>();
  @ViewChild('coachMessagesEl') private messagesEl?: ElementRef<HTMLElement>;

  protected readonly minimized = signal(false);
  protected readonly maximized = signal(false);
  protected readonly messages = signal<AiCoachMessage[]>([]);
  protected readonly sending = signal(false);
  protected draft = '';
  /** Coach replies type out once; a reply already shown stays put when the window reopens. */
  protected readonly reveal = new ChatRevealTracker();
  protected isOpen = false;

  constructor(
    private readonly aiCoachService: AiCoachService,
    private readonly toastService: ToastService
  ) {}

  @Input() set open(value: boolean) {
    if (value && !this.isOpen) {
      this.minimized.set(false);
      if (this.messages().length === 0) {
        this.messages.set([createMessage('assistant', GREETING)]);
      }
    }
    if (!value) {
      this.minimized.set(false);
      this.maximized.set(false);
    }
    this.isOpen = value;
  }

  protected toggleMinimize(): void {
    this.minimized.update(current => !current);
  }

  protected toggleMaximize(): void {
    const next = !this.maximized();
    this.maximized.set(next);
    if (next) {
      this.minimized.set(false);
    }
  }

  protected close(): void {
    this.closed.emit();
  }

  async send(): Promise<void> {
    const message = this.draft.trim();
    if (!message || this.sending()) {
      return;
    }

    const nextMessages = [...this.messages(), createMessage('user', message)];
    this.messages.set(nextMessages);
    this.draft = '';
    this.sending.set(true);
    this.scrollToBottom();

    try {
      const reply = await this.aiCoachService.ask(nextMessages, message);
      this.messages.update(current => [...current, createMessage('assistant', reply)]);
    } catch (error: any) {
      const fallback = error?.message || 'Unable to reach the AI Coach right now.';
      this.messages.update(current => [...current, createMessage('assistant', fallback)]);
      this.toastService.error(fallback);
    } finally {
      this.sending.set(false);
    }
  }

  protected messageKey(message: AiCoachMessage): string {
    return `${message.createdAt}|${message.role}`;
  }

  protected readonly trackMessage = (_index: number, message: AiCoachMessage): string => this.messageKey(message);

  /** Follows a typing reply unless the user scrolled up to read earlier messages. */
  protected followReply(container: HTMLElement): void {
    if (isNearBottom(container)) {
      container.scrollTop = container.scrollHeight;
    }
  }

  protected onComposerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }

    event.preventDefault();
    void this.send();
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const container = this.messagesEl?.nativeElement;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    });
  }
}

function createMessage(role: 'assistant' | 'user', content: string): AiCoachMessage {
  return { role, content, createdAt: new Date().toISOString() };
}
