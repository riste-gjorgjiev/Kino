import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Lists } from './lists';

describe('Lists placeholder', () => {
  it('explains the Phase 4 hook and links back to Films', async () => {
    await TestBed.configureTestingModule({
      imports: [Lists],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(Lists);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Lists are coming soon');
    expect(element.textContent).toContain('Phase 4');
    expect(element.querySelector('a[href="/films"]')).not.toBeNull();
  });
});
