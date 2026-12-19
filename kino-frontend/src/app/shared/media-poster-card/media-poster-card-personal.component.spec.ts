import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MediaPosterCardComponent } from './media-poster-card.component';

describe('MediaPosterCardComponent personal footer', () => {
  it('renders read-only stars, heart and review icon under the poster with episode query params and zero HTTP', () => {
    TestBed.configureTestingModule({
      imports: [MediaPosterCardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(MediaPosterCardComponent);
    fixture.componentRef.setInput('item', {
      id: 1396, mediaType: 'TV', title: 'Breaking Bad', posterUrl: null, rating: 9.1, date: '2008-01-20',
    });
    fixture.componentRef.setInput('detailLink', ['/tv/details', 1396]);
    fixture.componentRef.setInput('detailQueryParams', { seasonNumber: 1, episodeNumber: 2 });
    fixture.componentRef.setInput('quickActions', false);
    fixture.componentRef.setInput('showPersonal', true);
    fixture.componentRef.setInput('personalStars', 4.5);
    fixture.componentRef.setInput('liked', true);
    fixture.componentRef.setInput('hasReview', true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-personal-meta]')).not.toBeNull();
    expect(element.querySelector('.star-display')?.getAttribute('data-stars')).toBe('4.5');
    expect(element.querySelector('[data-liked="true"]')).not.toBeNull();
    expect(element.querySelector('[data-has-review="true"]')).not.toBeNull();
    expect(element.querySelector('a.poster-link')?.getAttribute('href')).toContain('seasonNumber=1');
    expect(element.querySelector('a.poster-link')?.getAttribute('href')).toContain('episodeNumber=2');
    expect(element.querySelector('[data-poster-actions]')).toBeNull();
    http.expectNone(() => true);
    http.verify();
  });
});
