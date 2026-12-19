import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { cacheStubProvider } from '../../../testing/cache-stub';
import { WaterGoalService } from './water-goal.service';

describe('WaterGoalService', () => {
  let service: WaterGoalService;
  let http: HttpTestingController;
  const isWaterGoal = (req: { method: string; url: string }) =>
    req.method === 'GET' && /\/nutrition\/water-goal$/i.test(req.url);
  const body = { success: true, data: { waterMl: 2500, source: 'weight', customMl: null } };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('https://api.test'), cacheStubProvider()] });
    service = TestBed.inject(WaterGoalService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shares one request between callers while it is in flight', async () => {
    const first = firstValueFrom(service.load());
    const second = firstValueFrom(service.load());
    const third = firstValueFrom(service.load());

    const requests = http.match(isWaterGoal);
    expect(requests.length).toBe(1);
    requests[0].flush(body);

    expect((await first).waterMl).toBe(2500);
    expect((await second).waterMl).toBe(2500);
    expect((await third).waterMl).toBe(2500);
    expect(service.goal()?.waterMl).toBe(2500);
  });

  it('returns the loaded target without a new request', async () => {
    const initial = firstValueFrom(service.load());
    http.expectOne(isWaterGoal).flush(body);
    await initial;

    for (let i = 0; i < 20; i++) {
      expect((await firstValueFrom(service.load())).waterMl).toBe(2500);
    }
    http.expectNone(isWaterGoal);
  });

  it('fetches again when asked to refresh', async () => {
    const initial = firstValueFrom(service.load());
    http.expectOne(isWaterGoal).flush(body);
    await initial;

    const refreshed = firstValueFrom(service.load(true));
    http.expectOne(isWaterGoal).flush({ success: true, data: { waterMl: 3000, source: 'custom', customMl: 3000 } });
    expect((await refreshed).waterMl).toBe(3000);
    expect(service.goal()?.waterMl).toBe(3000);
  });

  it('allows a new request after a failed one', async () => {
    const failed = firstValueFrom(service.load()).catch(() => 'failed');
    http.expectOne(isWaterGoal).flush('boom', { status: 500, statusText: 'Server Error' });
    expect(await failed).toBe('failed');

    const retry = firstValueFrom(service.load());
    http.expectOne(isWaterGoal).flush(body);
    expect((await retry).waterMl).toBe(2500);
  });
});
