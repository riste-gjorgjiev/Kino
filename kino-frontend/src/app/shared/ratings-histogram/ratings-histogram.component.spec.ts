import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RatingSummaryDto } from '../../core/models/rating-summary.models';
import { RatingsHistogramComponent } from './ratings-histogram.component';

const COUNTS = [1, 0, 3, 2, 5, 4, 0, 8, 6, 10];
const LABELS = ['0.5★', '1★', '1.5★', '2★', '2.5★', '3★', '3.5★', '4★', '4.5★', '5★'];

function summary(overrides: Partial<RatingSummaryDto> = {}): RatingSummaryDto {
  return {
    averageStars: 4.26,
    totalRatings: 39,
    totalWatches: 17,
    totalLikes: 6,
    distribution: Object.fromEntries(COUNTS.map((count, index) => [String(index + 1), count])),
    ...overrides,
  };
}

function emptySummary(): RatingSummaryDto {
  return summary({
    averageStars: null,
    totalRatings: 0,
    totalWatches: 0,
    totalLikes: 0,
    distribution: {},
  });
}

function text(element: Element | null): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function countLabel(count: number): string {
  return `${count} ${count === 1 ? 'rating' : 'ratings'}`;
}

describe('RatingsHistogramComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RatingsHistogramComponent],
    }).compileComponents();
  });

  function create(options: {
    summary?: RatingSummaryDto | null;
    loading?: boolean;
    error?: string;
  } = {}): ComponentFixture<RatingsHistogramComponent> {
    const fixture = TestBed.createComponent(RatingsHistogramComponent);
    fixture.componentRef.setInput(
      'summary',
      options.summary === undefined ? summary() : options.summary,
    );
    fixture.componentRef.setInput('loading', options.loading ?? false);
    fixture.componentRef.setInput('error', options.error ?? '');
    fixture.detectChanges();
    return fixture;
  }

  function element(fixture: ComponentFixture<RatingsHistogramComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function buckets(fixture: ComponentFixture<RatingsHistogramComponent>): HTMLElement[] {
    return [...element(fixture).querySelectorAll<HTMLElement>('.rating-bucket')];
  }

  function bars(fixture: ComponentFixture<RatingsHistogramComponent>): HTMLElement[] {
    return [...element(fixture).querySelectorAll<HTMLElement>('.rating-bar')];
  }

  it('renders the populated average, total and compact secondary stats with accessible labels', () => {
    const fixture = create();
    const root = element(fixture);
    const section = root.querySelector('section')!;
    const heading = root.querySelector('h2')!;

    expect(text(root.querySelector('.average-number'))).toBe('4.3');
    expect(text(root.querySelector('.average-star'))).toBe('★');
    expect(text(root.querySelector('.total-ratings'))).toBe('39 ratings');
    expect(text(root.querySelector('.secondary-stats'))).toContain('17 watches');
    expect(text(root.querySelector('.secondary-stats'))).toContain('6 likes');
    expect(root.querySelector('.average-rating')!.getAttribute('aria-label')).toBe(
      'Average community rating: 4.3 out of 5 stars',
    );
    expect(section.getAttribute('aria-labelledby')).toBe(heading.id);
    expect(text(heading)).toBe('Community ratings');
    expect(root.querySelector('.rating-chart')!.getAttribute('role')).toBe('group');
    expect(root.querySelector('.rating-chart')!.getAttribute('aria-label')).toBe(
      'Community rating distribution',
    );
  });

  it('renders exactly ten ordered buckets with every label, count and screen-reader description', () => {
    const fixture = create();
    const renderedBuckets = buckets(fixture);
    const tracks = [...element(fixture).querySelectorAll<HTMLElement>('.rating-bar-track')];

    expect(renderedBuckets).toHaveLength(10);
    expect(bars(fixture)).toHaveLength(10);
    expect(tracks).toHaveLength(10);

    renderedBuckets.forEach((bucket, index) => {
      const score = index + 1;
      const stars = score / 2;
      const count = COUNTS[index];
      const description = `${stars} ${stars === 1 ? 'star' : 'stars'}: ${countLabel(count)}`;
      const track = tracks[index];
      const tooltip = bucket.querySelector<HTMLElement>('.rating-tooltip')!;

      expect(bucket.getAttribute('data-score')).toBe(String(score));
      expect(bucket.getAttribute('data-count')).toBe(String(count));
      expect(text(bucket.querySelector('.rating-label'))).toBe(LABELS[index]);
      expect(text(tooltip)).toBe(countLabel(count));
      expect(text(bucket.querySelector('.sr-only'))).toBe(description);
      expect(track.getAttribute('tabindex')).toBe('0');
      expect(track.getAttribute('role')).toBe('img');
      expect(track.getAttribute('aria-label')).toBe(description);
      expect(track.getAttribute('aria-describedby')).toBe(tooltip.id);
      expect(tooltip.getAttribute('role')).toBe('tooltip');
    });
  });

  it('normalizes heights against the maximum bucket and gives zero buckets a visible baseline', () => {
    const fixture = create();
    const renderedBars = bars(fixture);

    renderedBars.forEach((bar, index) => {
      expect(Number.parseFloat(bar.style.height)).toBeCloseTo((COUNTS[index] / 10) * 100);
    });
    expect(renderedBars[9].style.height).toBe('100%');
    expect(renderedBars[1].style.height).toBe('0%');
    expect(renderedBars[1].classList.contains('is-zero')).toBe(true);
    expect(getComputedStyle(renderedBars[1]).minHeight).toBe('3px');
    expect(renderedBars[6].classList.contains('is-zero')).toBe(true);
  });

  it('shows the exact count in a hover tooltip and hides it on mouse leave', () => {
    const fixture = create();
    const bucket = buckets(fixture)[4];
    const tooltip = bucket.querySelector<HTMLElement>('.rating-tooltip')!;

    expect(tooltip.classList.contains('is-visible')).toBe(false);
    bucket.dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();
    expect(tooltip.classList.contains('is-visible')).toBe(true);
    expect(text(tooltip)).toBe('5 ratings');

    bucket.dispatchEvent(new Event('mouseleave'));
    fixture.detectChanges();
    expect(tooltip.classList.contains('is-visible')).toBe(false);
  });

  it('shows the same exact count on keyboard focus and removes it on blur', () => {
    const fixture = create();
    const bucket = buckets(fixture)[7];
    const track = bucket.querySelector<HTMLElement>('.rating-bar-track')!;
    const tooltip = bucket.querySelector<HTMLElement>('.rating-tooltip')!;

    track.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(tooltip.classList.contains('is-visible')).toBe(true);
    expect(text(tooltip)).toBe('8 ratings');
    expect(track.getAttribute('aria-label')).toBe('4 stars: 8 ratings');

    track.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(tooltip.classList.contains('is-visible')).toBe(false);
  });

  it('shows the clean empty state when totalRatings is zero', () => {
    const fixture = create({ summary: emptySummary() });
    const root = element(fixture);

    expect(text(root.querySelector('.ratings-empty'))).toBe('No Kino ratings yet');
    expect(root.textContent).toContain('No Kino ratings yet');
    expect(root.querySelectorAll('.rating-bar')).toHaveLength(0);
    expect(root.querySelector('.average-rating')).toBeNull();
    expect(root.querySelector('[role="status"]')).toBeNull();
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows an independent loading state without requiring a summary or showing empty data', () => {
    const fixture = create({ summary: null, loading: true });
    const root = element(fixture);
    const status = root.querySelector('[role="status"]');

    expect(status).not.toBeNull();
    expect(text(status)).toContain('Loading community ratings');
    expect(root.querySelector('.ratings-empty')).toBeNull();
    expect(root.querySelectorAll('.rating-bar')).toHaveLength(0);
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps an existing summary visible while a refresh is loading', () => {
    const fixture = create({ loading: true });

    expect(element(fixture).querySelector('[role="status"]')).not.toBeNull();
    expect(bars(fixture)).toHaveLength(10);
    expect(text(element(fixture).querySelector('.total-ratings'))).toBe('39 ratings');
  });

  it('shows an error with Retry and emits the retry output without any service dependency', () => {
    const fixture = create({ summary: null, error: 'Could not load community ratings.' });
    const root = element(fixture);
    const alert = root.querySelector('[role="alert"]');
    const button = root.querySelector<HTMLButtonElement>('.retry-button')!;
    let retries = 0;
    fixture.componentInstance.retry.subscribe(() => retries++);

    expect(alert).not.toBeNull();
    expect(text(alert)).toContain('Could not load community ratings.');
    expect(text(button)).toBe('Retry');
    expect(root.querySelector('.ratings-empty')).toBeNull();

    button.click();
    expect(retries).toBe(1);
  });

  it('keeps stale ratings available beside an inline error', () => {
    const fixture = create({ error: 'Refresh failed' });

    expect(text(element(fixture).querySelector('[role="alert"]'))).toContain('Refresh failed');
    expect(bars(fixture)).toHaveLength(10);
    expect(element(fixture).querySelector('.ratings-empty')).toBeNull();
  });

  it('fills missing distribution keys with zeroes and handles an all-zero maximum safely', () => {
    const fixture = create({
      summary: summary({ totalRatings: 1, averageStars: 0.5, distribution: {} }),
    });
    const renderedBars = bars(fixture);

    expect(renderedBars).toHaveLength(10);
    renderedBars.forEach((bar, index) => {
      expect(bar.style.height).toBe('0%');
      expect(bar.classList.contains('is-zero')).toBe(true);
      expect(text(buckets(fixture)[index].querySelector('.rating-tooltip'))).toBe('0 ratings');
    });
    expect(element(fixture).textContent).not.toContain('NaN');
  });

  it('uses singular labels for one rating, watch and like', () => {
    const fixture = create({
      summary: summary({
        averageStars: 0.5,
        totalRatings: 1,
        totalWatches: 1,
        totalLikes: 1,
        distribution: { 1: 1 },
      }),
    });
    const root = element(fixture);

    expect(text(root.querySelector('.total-ratings'))).toBe('1 rating');
    expect(text(root.querySelector('.secondary-stats'))).toContain('1 watch');
    expect(text(root.querySelector('.secondary-stats'))).toContain('1 like');
    expect(text(buckets(fixture)[0].querySelector('.rating-tooltip'))).toBe('1 rating');
    expect(buckets(fixture)[0].querySelector('.rating-bar-track')!.getAttribute('aria-label')).toBe(
      '0.5 stars: 1 rating',
    );
  });

  it('reacts to summary input changes', () => {
    const fixture = create();
    expect(bars(fixture)).toHaveLength(10);

    fixture.componentRef.setInput('summary', emptySummary());
    fixture.detectChanges();
    expect(element(fixture).querySelector('.ratings-empty')).not.toBeNull();
    expect(bars(fixture)).toHaveLength(0);

    fixture.componentRef.setInput('summary', summary({ averageStars: 2.25 }));
    fixture.detectChanges();
    expect(text(element(fixture).querySelector('.average-number'))).toBe('2.3');
    expect(bars(fixture)).toHaveLength(10);
  });
});
