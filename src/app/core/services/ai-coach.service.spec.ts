import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AI_COACH_TIMEOUT_MS, AiCoachMessage, AiCoachService } from './ai-coach.service';
import { environment } from '../../../environments/environment';

describe('AiCoachService', () => {
  let service: AiCoachService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/ai-coach/messages`;
  const message = (role: 'assistant' | 'user', content: string): AiCoachMessage =>
    ({ role, content, createdAt: new Date().toISOString() });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AiCoachService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the new message and earlier turns, never any instructions', async () => {
    const conversation = [message('user', 'Hi'), message('assistant', 'Hello!'), message('user', 'What should I eat?')];
    const reply = service.ask(conversation, 'What should I eat?');

    const request = http.expectOne(url);
    expect(request.request.body).toEqual({
      message: 'What should I eat?',
      history: [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello!' }]
    });
    request.flush({ success: true, data: { reply: 'Try moi moi.' } });

    expect(await reply).toBe('Try moi moi.');
  });

  it('surfaces the message from the server when the plan does not include the coach', async () => {
    const reply = service.ask([message('user', 'Hi')], 'Hi');
    http.expectOne(url).flush(
      { success: false, errors: ['AI Coach is available on paid plans.'] },
      { status: 403, statusText: 'Forbidden' });

    await expectAsync(reply).toBeRejectedWithError('AI Coach is available on paid plans.');
  });

  it('gives up after the time-out so the typing indicator stops', fakeAsync(() => {
    let failure: Error | undefined;
    service.ask([message('user', 'Hi')], 'Hi').catch(error => failure = error);
    const request = http.expectOne(url);

    tick(AI_COACH_TIMEOUT_MS + 1);
    flushMicrotasks();
    expect(request.cancelled).toBeTrue();
    expect(failure?.message).toBe('The AI coach stopped. Please try again.');
  }));
});
