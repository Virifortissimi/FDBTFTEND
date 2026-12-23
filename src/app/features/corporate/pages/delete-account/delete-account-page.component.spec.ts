import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DeleteAccountPageComponent } from './delete-account-page.component';

describe('DeleteAccountPageComponent', () => {
  function render(): HTMLElement {
    TestBed.configureTestingModule({ imports: [DeleteAccountPageComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DeleteAccountPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('explains deletion in the app, by email and the 30-day restore window', () => {
    const page = render();
    const text = page.textContent ?? '';

    expect(text).toContain('Delete account');
    expect(text).toContain('For 30 days');
    expect(text).toContain('permanently deleted');
    const mail = page.querySelector<HTMLAnchorElement>('a[href^="mailto:"]');
    expect(mail?.getAttribute('href')).toBe('mailto:support@foodbot.ng?subject=Delete%20my%20account');
  });
});
