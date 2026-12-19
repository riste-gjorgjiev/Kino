import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Component, viewChild } from '@angular/core';
import { WatchlistCardComponent } from './watchlist-card.component';
import { WatchlistEntryDto } from '../../core/models/watchlist.models';

const movie: WatchlistEntryDto = {
  id: 42,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 550,
  title: 'Fight Club',
  subtitle: null,
  posterUrl: null,
  releaseDate: '1999-10-15',
  rating: 8.4,
  addedAt: '2026-12-01T10:00:00Z',
  detailId: 550,
  seasonNumber: null,
  episodeNumber: null,
};

const episode: WatchlistEntryDto = {
  ...movie,
  id: 43,
  itemType: 'EPISODE',
  mediaType: 'TV',
  tmdbId: 1396,
  title: 'Breaking Bad — Pilot',
  subtitle: 'Pilot',
  detailId: 1396,
  seasonNumber: 1,
  episodeNumber: 2,
};

@Component({
  imports: [WatchlistCardComponent],
  template: `<app-watchlist-card #card [entry]="entry" [removing]="removing" [error]="error" (removed)="removed.push($event)" />`,
})
class Host {
  entry: WatchlistEntryDto = movie;
  removing = false;
  error = '';
  removed: WatchlistEntryDto[] = [];
  readonly card = viewChild.required(WatchlistCardComponent);
}

describe('WatchlistCardComponent', () => {
  let fixture: ComponentFixture<Host>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
  });

  function render(entry: WatchlistEntryDto, changes: Partial<{ removing: boolean; error: string }> = {}) {
    fixture.componentInstance.entry = entry;
    fixture.componentInstance.removing = changes.removing ?? false;
    fixture.componentInstance.error = changes.error ?? '';
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('shows the title, type, rating and release year', () => {
    render(movie);

    expect(text()).toContain('Fight Club');
    expect(text()).toContain('Film');
    expect(text()).toContain('⭐ 8.4');
    expect(text()).toContain('TMDB');
    expect(text()).toContain('1999');
    expect(text()).not.toContain('Released');
  });

  it('links a movie to its details page', () => {
    render(movie);

    expect(fixture.componentInstance.card().getLink()).toEqual(['/movies/details', 550]);
  });

  it('shows the episode code and links the parent show', () => {
    render(episode);

    expect(text()).toContain('Episode');
    expect(text()).toContain('S1 E2');
    expect(text()).toContain('Pilot');
    expect(fixture.componentInstance.card().getLink()).toEqual(['/tv/details', 1396]);
  });

  it('emits the row when Remove is clicked', () => {
    render(movie);
    const remove = (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.remove-btn')!;

    expect(remove.getAttribute('aria-label')).toBe('Remove Fight Club from watchlist');
    remove.click();

    expect(fixture.componentInstance.removed).toEqual([movie]);
  });

  it('disables Remove while the row is being removed and shows the row error', () => {
    render(movie, { removing: true, error: 'Could not remove this title.' });

    const remove = (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.remove-btn')!;
    expect(remove.disabled).toBe(true);
    expect(text()).toContain('Removing…');
    expect(text()).toContain('Could not remove this title.');
  });

  it('keeps a single empty date line when there is no release date', () => {
    render({ ...movie, releaseDate: null, rating: null });

    expect(text()).toContain('—');
    expect(text()).not.toContain('Added');
    expect(text()).not.toContain('Released');
    expect(text()).not.toContain('⭐');
  });
});
