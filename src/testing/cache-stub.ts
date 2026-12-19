import { ClientCacheService } from '../app/core/services/client-cache.service';

/** An in-memory ClientCacheService for unit tests (the real one needs AuthService and localStorage). */
export function cacheStubProvider() {
    const store = new Map<string, unknown>();
    return {
        provide: ClientCacheService,
        useValue: {
            get: (key: string) => (store.has(key) ? { data: store.get(key), cachedAt: '', version: 1 } : null),
            getFresh: (key: string) => store.get(key) ?? null,
            set: (key: string, data: unknown) => { store.set(key, data); },
            remove: (key: string) => { store.delete(key); }
        }
    };
}
