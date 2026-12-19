import { TestBed } from '@angular/core/testing';
import { RatingsHistogramComponent } from './ratings-histogram.component';
import { ProfileSummaryDto } from '../../core/models/profile.models';

const personal: ProfileSummaryDto = {
  watchlistCount: 0, likesCount: 0, ratingsCount: 2, reviewsCount: 0,
  watchedCount: 0, watchedThisYearCount: 0, averageStars: 4.5,
  ratingDistribution: { 8: 1, 9: 1 }, pinnedFavorites: [],
};

describe('RatingsHistogramComponent personal mode', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [RatingsHistogramComponent] }).compileComponents();
  });

  it('uses personal labels/data and never shows community-only stats or converts the average', () => {
    const fixture = TestBed.createComponent(RatingsHistogramComponent);
    fixture.componentRef.setInput('personalSummary', personal);
    fixture.componentRef.setInput('variant', 'personal');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Your ratings');
    expect(element.querySelector('.average-number')?.textContent?.trim()).toBe('4.5');
    expect(element.querySelector('.total-ratings')?.textContent?.trim()).toBe('2 ratings');
    expect(element.querySelector('.secondary-stats')).toBeNull();
    expect(element.querySelectorAll('.rating-bucket')).toHaveLength(10);
    expect(element.querySelector('[data-score="9"]')?.getAttribute('data-count')).toBe('1');
    expect(element.textContent).not.toContain('Community');
    expect(element.textContent).not.toContain('watches');
  });

  it('accepts canonical individual inputs and a personal empty state', () => {
    const fixture = TestBed.createComponent(RatingsHistogramComponent);
    fixture.componentRef.setInput('variant', 'personal');
    fixture.componentRef.setInput('ratingDistribution', {});
    fixture.componentRef.setInput('ratingsCount', 0);
    fixture.componentRef.setInput('averageStars', null);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.ratings-empty')?.textContent).toContain('No personal ratings yet');
    expect(element.textContent).not.toContain('community');
  });
});
