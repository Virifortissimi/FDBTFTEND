import { embeddingPageOrigin } from './embed-host';

describe('embeddingPageOrigin', () => {
  it('uses the closest ancestor origin when the browser reports it', () => {
    expect(embeddingPageOrigin(['https://partner.example', 'https://top.example'], 'https://other.example/page'))
      .toBe('https://partner.example');
  });

  it('falls back to the referrer origin', () => {
    expect(embeddingPageOrigin(null, 'https://partner.example/blog/post?x=1')).toBe('https://partner.example');
    expect(embeddingPageOrigin([], 'https://partner.example/')).toBe('https://partner.example');
  });

  it('uses * only when the framing page is unknown', () => {
    expect(embeddingPageOrigin(null, '')).toBe('*');
    expect(embeddingPageOrigin(['null'], 'not a url')).toBe('*');
  });
});
