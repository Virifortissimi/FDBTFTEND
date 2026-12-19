import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { CommunicationsService } from '../../../../core/services/communications.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
    selector: 'app-contact-page',
    imports: [CommonModule, FormsModule, RouterLink],
    template: `
    <section class="page">
      <div class="page__inner">
        <div class="page__header">
          <h1 class="type-display">Contact us</h1>
          <p class="type-body page__lede">We usually reply within one working day.</p>
        </div>

        <dl class="contact-channels">
          <div *ngFor="let c of contactChannels" class="contact-channel">
            <dt class="type-title" style="font-size: 1rem;">{{c.title}}</dt>
            <dd class="type-body-s">{{c.desc}}</dd>
            <dd><a [href]="'mailto:' + c.email">{{c.email}}</a></dd>
          </div>
        </dl>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-6" style="margin-top: 2rem;">
          <form class="card space-y-4" (ngSubmit)="submitContact()">
            <h2 class="type-title">Send a message</h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="form-label" for="contact-name">Name</label>
                <input id="contact-name" name="name" [(ngModel)]="contactForm.name" class="form-input" type="text" autocomplete="name">
              </div>
              <div>
                <label class="form-label" for="contact-email">Email</label>
                <input id="contact-email" name="email" [(ngModel)]="contactForm.email" class="form-input" type="email" autocomplete="email">
              </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="form-label" for="contact-category">Topic</label>
                <select id="contact-category" name="category" [(ngModel)]="contactForm.category" class="form-input">
                  <option value="support">Support</option>
                  <option value="partnerships">Partnerships</option>
                  <option value="press">Press</option>
                </select>
              </div>
              <div>
                <label class="form-label" for="contact-company">Company (optional)</label>
                <input id="contact-company" name="company" [(ngModel)]="contactForm.company" class="form-input" type="text">
              </div>
            </div>
            <div>
              <label class="form-label" for="contact-subject">Subject</label>
              <input id="contact-subject" name="subject" [(ngModel)]="contactForm.subject" class="form-input" type="text">
            </div>
            <div>
              <label class="form-label" for="contact-message">Message</label>
              <textarea id="contact-message" name="message" [(ngModel)]="contactForm.message" class="form-input" rows="5" style="height: auto; padding: 0.625rem 0.875rem;"></textarea>
              <p class="form-helper">For a problem, include your account email and the steps you took.</p>
            </div>
            <button class="btn-green" type="submit" [disabled]="contactSubmitting || !canSubmitContact()">
              {{ contactSubmitting ? 'Sending...' : 'Send message' }}
            </button>
          </form>

          <form class="card space-y-4" (ngSubmit)="submitApiAccessRequest()">
            <h2 class="type-title">Request API access</h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="form-label" for="api-name">Name</label>
                <input id="api-name" name="name" [(ngModel)]="apiForm.name" class="form-input" type="text" autocomplete="name">
              </div>
              <div>
                <label class="form-label" for="api-email">Email</label>
                <input id="api-email" name="email" [(ngModel)]="apiForm.email" class="form-input" type="email" autocomplete="email">
              </div>
            </div>
            <div>
              <label class="form-label" for="api-company">Company or product</label>
              <input id="api-company" name="company" [(ngModel)]="apiForm.company" class="form-input" type="text">
            </div>
            <div>
              <label class="form-label" for="api-use-case">What do you want to build?</label>
              <textarea id="api-use-case" name="useCase" [(ngModel)]="apiForm.useCase" class="form-input" rows="4" style="height: auto; padding: 0.625rem 0.875rem;"></textarea>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="form-label" for="api-traffic">Expected traffic (optional)</label>
                <input id="api-traffic" name="expectedTraffic" [(ngModel)]="apiForm.expectedTraffic" class="form-input" type="text">
              </div>
              <div>
                <label class="form-label" for="api-endpoints">Endpoints you need (optional)</label>
                <input id="api-endpoints" name="requestedEndpoints" [(ngModel)]="apiForm.requestedEndpoints" class="form-input" type="text">
              </div>
            </div>
            <button class="btn-green" type="submit" [disabled]="apiSubmitting || !canSubmitApiRequest()">
              {{ apiSubmitting ? 'Submitting...' : 'Request API access' }}
            </button>
            <p class="form-helper">Want to try the API first? Create a test key on the <a routerLink="/integrations">integrations page</a>.</p>
          </form>
        </div>
      </div>
    </section>
  `
})
export class ContactPageComponent {
  contactSubmitting = false;
  apiSubmitting = false;

  readonly contactChannels = [
    { title: 'Support', desc: 'Account, bugs, billing, and day-to-day help.', email: 'support@foodbot.ng' },
    { title: 'Partnerships', desc: 'Commercial partnerships, distribution, and brand collaborations.', email: 'partners@foodbot.ng' },
    { title: 'API and integrations', desc: 'Client integrations, custom API access, and technical onboarding.', email: 'api@foodbot.ng' },
    { title: 'Press', desc: 'Interviews, speaking, media assets, and announcements.', email: 'press@foodbot.ng' }
  ];

  contactForm = {
    name: '',
    email: '',
    category: 'support',
    company: '',
    subject: '',
    message: ''
  };

  apiForm = {
    name: '',
    email: '',
    company: '',
    useCase: '',
    expectedTraffic: '',
    requestedEndpoints: ''
  };

  constructor(
    private readonly communicationsService: CommunicationsService,
    private readonly toastService: ToastService
  ) {}

  canSubmitContact(): boolean {
    return !!this.contactForm.name.trim() && !!this.contactForm.email.trim() && !!this.contactForm.message.trim();
  }

  canSubmitApiRequest(): boolean {
    return !!this.apiForm.name.trim() && !!this.apiForm.email.trim() && !!this.apiForm.company.trim() && !!this.apiForm.useCase.trim();
  }

  submitContact(): void {
    if (!this.canSubmitContact() || this.contactSubmitting) {
      return;
    }

    this.contactSubmitting = true;
    this.communicationsService.submitContact(this.contactForm).pipe(
      finalize(() => {
        this.contactSubmitting = false;
      })
    ).subscribe({
      next: () => {
        this.contactForm = {
          name: '',
          email: '',
          category: 'support',
          company: '',
          subject: '',
          message: ''
        };
        this.toastService.success('Your message has been sent. Check your inbox for confirmation.');
      },
      error: () => this.toastService.error('Unable to send your message right now.')
    });
  }

  submitApiAccessRequest(): void {
    if (!this.canSubmitApiRequest() || this.apiSubmitting) {
      return;
    }

    this.apiSubmitting = true;
    this.communicationsService.submitApiAccessRequest(this.apiForm).pipe(
      finalize(() => {
        this.apiSubmitting = false;
      })
    ).subscribe({
      next: () => {
        this.apiForm = {
          name: '',
          email: '',
          company: '',
          useCase: '',
          expectedTraffic: '',
          requestedEndpoints: ''
        };
        this.toastService.success('Your API access request has been submitted. Check your inbox for confirmation.');
      },
      error: () => this.toastService.error('Unable to submit your API request right now.')
    });
  }
}
