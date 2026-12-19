import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StarDisplayComponent } from './star-display.component';

describe('StarDisplayComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StarDisplayComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('renders display-ready half stars with no HTTP or raw-score conversion', () => {
    const fixture = TestBed.createComponent(StarDisplayComponent);
    fixture.componentRef.setInput('stars', 4.5);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const fills = [...element.querySelectorAll<HTMLElement>('.star')].map(star => star.style.getPropertyValue('--fill'));
    expect(fills).toEqual(['100%', '100%', '100%', '100%', '50%']);
    expect(element.querySelector('.star-display')?.getAttribute('aria-label')).toBe('4.5 / 5 stars');
    expect(element.textContent).toContain('4.5 / 5');
    http.expectNone(() => true);
  });

  it('supports the explicit displayStars alias, null and clamping', () => {
    const fixture = TestBed.createComponent(StarDisplayComponent);
    fixture.componentRef.setInput('displayStars', 3.5);
    fixture.componentRef.setInput('stars', 1);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('3.5 / 5');
    fixture.componentRef.setInput('displayStars', null);
    fixture.componentRef.setInput('stars', null);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Not rated');
    fixture.componentRef.setInput('stars', 99);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.star-display')?.getAttribute('data-stars')).toBe('5');
  });
});
