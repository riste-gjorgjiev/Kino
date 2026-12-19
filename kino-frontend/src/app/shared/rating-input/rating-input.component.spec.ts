import { TestBed } from '@angular/core/testing';
import { RatingInputComponent } from './rating-input.component';

describe('RatingInputComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [RatingInputComponent] }).compileComponents();
  });

  it('renders ten draft halves and emits without any HTTP dependency', () => {
    const fixture = TestBed.createComponent(RatingInputComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const emitted: Array<number | null> = [];
    component.scoreChange.subscribe(value => emitted.push(value));
    const halves = fixture.nativeElement.querySelectorAll('button');
    expect(halves.length).toBe(10);

    halves[6].click();
    expect(emitted).toEqual([7]);
    component.score = 7;
    halves[6].click();
    expect(emitted).toEqual([7, null]);
  });
});
