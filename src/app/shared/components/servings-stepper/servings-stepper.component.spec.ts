import { TestBed } from '@angular/core/testing';
import { ServingsStepperComponent } from './servings-stepper.component';

describe('ServingsStepperComponent', () => {
    it('steps by 0.5 within bounds and rounds typed values', () => {
        const fixture = TestBed.createComponent(ServingsStepperComponent);
        const stepper = fixture.componentInstance;
        fixture.detectChanges();

        stepper.change(0.5);
        expect(stepper.value).toBe(1.5);
        stepper.set('0.1');
        expect(stepper.value).toBe(0.5);
        stepper.set('2.3');
        expect(stepper.value).toBe(2.5);
        stepper.set('99');
        expect(stepper.value).toBe(10);
        stepper.set('abc');
        expect(stepper.value).toBe(10);
    });

    it('labels the buttons for screen readers', () => {
        const fixture = TestBed.createComponent(ServingsStepperComponent);
        fixture.detectChanges();
        const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
        expect(buttons[0].getAttribute('aria-label')).toBe('Fewer servings');
        expect(buttons[1].getAttribute('aria-label')).toBe('More servings');
        expect((fixture.nativeElement as HTMLElement).querySelector('label')?.getAttribute('for')).toBeTruthy();
    });
});
