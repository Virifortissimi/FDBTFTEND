import { DestroyRef, ElementRef, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute } from '@angular/router';

/** Options a partner can set on an embed through its URL. */
export interface EmbedOptions {
  /** Accent colour for buttons and highlights, as a hex code without the #. */
  accent: string | null;
  /** The partner's reference, passed on when a visitor follows a link to FoodBot. */
  ref: string | null;
  /** True when the embed is in test mode: it shows a "Test mode" label. */
  testMode: boolean;
}

/** Reads the embed's options from the URL. Call while the component is being created. */
export function readEmbedOptions(): EmbedOptions {
  const params = inject(ActivatedRoute).snapshot.queryParamMap;
  const accent = params.get('accent');
  const ref = params.get('ref');

  return {
    accent: accent && /^[0-9a-fA-F]{6}$/.test(accent) ? `#${accent}` : null,
    ref: ref && /^[A-Za-z0-9_-]{1,40}$/.test(ref) ? ref : null,
    testMode: params.get('mode') === 'test'
  };
}

/** A link back to FoodBot that carries the partner's reference. */
export function foodbotLink(path: string, options: EmbedOptions): string {
  const url = new URL(path, 'https://foodbot.ng');
  url.searchParams.set('utm_source', 'embed');
  if (options.ref) {
    url.searchParams.set('ref', options.ref);
  }
  return url.toString();
}

/**
 * Tells the page that hosts the iframe how tall the embed is, so the partner's page can
 * size the frame to fit and avoid a scrollbar inside it. The loader script (embed.js)
 * listens for this message. Call while the component is being created.
 */
export function reportEmbedHeight(): void {
  const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  const destroyRef = inject(DestroyRef);
  if (!isPlatformBrowser(inject(PLATFORM_ID)) || window.parent === window || typeof ResizeObserver === 'undefined') {
    return;
  }

  const targetOrigin = embeddingPageOrigin();
  const send = () => window.parent.postMessage(
    { type: 'foodbot:resize', height: Math.ceil(host.getBoundingClientRect().height) },
    targetOrigin
  );
  const observer = new ResizeObserver(send);
  observer.observe(host);
  destroyRef.onDestroy(() => observer.disconnect());
}

/**
 * The origin of the page that frames the embed, so the height message goes only there. Chrome and
 * Safari report it in location.ancestorOrigins; otherwise the referrer is used. When neither is
 * known (a partner page sent no referrer) it falls back to '*': the message only holds a height.
 */
export function embeddingPageOrigin(
  ancestorOrigins: ArrayLike<string> | null | undefined = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins,
  referrer: string = document.referrer
): string {
  const fromAncestors = ancestorOrigins && ancestorOrigins.length > 0 ? ancestorOrigins[0] : '';
  if (fromAncestors && fromAncestors !== 'null') {
    return fromAncestors;
  }

  try {
    const origin = referrer ? new URL(referrer).origin : '';
    return origin && origin !== 'null' ? origin : '*';
  } catch {
    return '*';
  }
}
