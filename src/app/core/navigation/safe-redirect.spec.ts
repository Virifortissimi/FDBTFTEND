import { DEFAULT_POST_AUTH_PATH, safeInternalRedirect } from './safe-redirect';

describe('safeInternalRedirect', () => {
  it('keeps internal paths with their query and fragment', () => {
    expect(safeInternalRedirect('/recipes')).toBe('/recipes');
    expect(safeInternalRedirect('/recipes/jollof-rice?tab=steps#top')).toBe('/recipes/jollof-rice?tab=steps#top');
    expect(safeInternalRedirect('  /pricing  ')).toBe('/pricing');
  });

  it('uses the default page for empty, root and home', () => {
    for (const value of [null, undefined, '', '   ', '/', '/home']) {
      expect(safeInternalRedirect(value)).toBe(DEFAULT_POST_AUTH_PATH);
    }
  });

  it('rejects other origins and schemes', () => {
    const attacks = [
      'https://evil.example/phish',
      'http://evil.example',
      '//evil.example/path',
      '/\\evil.example',
      '\\\\evil.example',
      '/\t/evil.example',
      'javascript:alert(1)',
      'data:text/html,hi',
      'recipes',
      '/%0a/evil'.replace('%0a', '\n')
    ];

    for (const value of attacks) {
      expect(safeInternalRedirect(value)).withContext(value).toBe(DEFAULT_POST_AUTH_PATH);
    }
  });

  it('uses the given fallback', () => {
    expect(safeInternalRedirect('https://evil.example', '/onboarding')).toBe('/onboarding');
  });
});
