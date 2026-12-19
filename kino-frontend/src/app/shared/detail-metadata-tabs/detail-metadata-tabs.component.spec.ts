import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MediaDetailsDto } from '../../core/models/media-details-dto';
import { DetailMetadataTabsComponent } from './detail-metadata-tabs.component';

const baseMedia: MediaDetailsDto = {
  id: 550,
  mediaType: 'MOVIE',
  title: 'Test Movie',
  tagline: null,
  overview: null,
  posterUrl: null,
  backdropUrl: null,
  rating: null,
  date: null,
  genres: ['Drama', 'Thriller'],
  runtimeMinutes: 139,
  status: 'Released',
  originalLanguage: 'en',
  creator: null,
  directors: [],
  crew: [
    {
      role: 'Director',
      members: [{
        id: 7,
        name: 'David Fincher',
        job: 'Director',
        department: 'Directing',
        profileUrl: null,
      }],
    },
    {
      role: 'Writer',
      members: [{
        id: 8,
        name: 'Jim Uhls',
        job: 'Screenplay',
        department: 'Writing',
        profileUrl: null,
      }],
    },
    { role: 'Composer', members: [] },
  ],
  spokenLanguages: ['English', 'German'],
  productionCountries: ['United States', 'Germany'],
  imdbId: 'tt0137523',
  cast: Array.from({ length: 14 }, (_, index) => ({
    id: index + 1,
    name: `Actor ${index + 1}`,
    character: `Character ${index + 1}`,
    profileUrl: '/headshot.jpg',
  })),
  videos: [],
  keywords: [{ id: 1, name: 'based on a novel' }],
  recommendations: [],
};

const tabLabels = ['CAST', 'CREW', 'DETAILS', 'GENRES'];
const tabIds = ['cast', 'crew', 'details', 'genres'];

function media(overrides: Partial<MediaDetailsDto> = {}): MediaDetailsDto {
  return { ...baseMedia, ...overrides };
}

function text(element: Element | null): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('DetailMetadataTabsComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DetailMetadataTabsComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  function create(overrides: Partial<MediaDetailsDto> = {}): ComponentFixture<DetailMetadataTabsComponent> {
    const fixture = TestBed.createComponent(DetailMetadataTabsComponent);
    fixture.componentRef.setInput('media', media(overrides));
    fixture.detectChanges();
    return fixture;
  }

  function root(fixture: ComponentFixture<DetailMetadataTabsComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function tabs(fixture: ComponentFixture<DetailMetadataTabsComponent>): HTMLButtonElement[] {
    return [...root(fixture).querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  }

  function tab(
    fixture: ComponentFixture<DetailMetadataTabsComponent>,
    label: string,
  ): HTMLButtonElement {
    const match = tabs(fixture).find(candidate => text(candidate) === label);
    if (!match) throw new Error(`Missing ${label} tab`);
    return match;
  }

  function panel(
    fixture: ComponentFixture<DetailMetadataTabsComponent>,
    id: string,
  ): HTMLElement {
    const match = root(fixture).querySelector<HTMLElement>(`[role="tabpanel"][data-tab="${id}"]`);
    if (!match) throw new Error(`Missing ${id} panel`);
    return match;
  }

  function clickTab(fixture: ComponentFixture<DetailMetadataTabsComponent>, label: string): void {
    tab(fixture, label).click();
    fixture.detectChanges();
  }

  function pressKey(
    fixture: ComponentFixture<DetailMetadataTabsComponent>,
    target: HTMLButtonElement,
    key: string,
  ): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  it('creates four accessible tabs with associated panels and one roving tabindex stop', () => {
    const fixture = create();
    const tabElements = tabs(fixture);

    expect(tabElements.map(candidate => text(candidate))).toEqual(tabLabels);
    expect(root(fixture).querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Media metadata');
    expect(tabElements.map(candidate => candidate.getAttribute('aria-selected'))).toEqual([
      'true', 'false', 'false', 'false',
    ]);
    expect(tabElements.map(candidate => candidate.getAttribute('tabindex'))).toEqual([
      '0', '-1', '-1', '-1',
    ]);

    tabElements.forEach((candidate, index) => {
      const controlledPanel = panel(fixture, tabIds[index]);
      expect(candidate.getAttribute('aria-controls')).toBe(controlledPanel.id);
      expect(controlledPanel.getAttribute('aria-labelledby')).toBe(candidate.id);
      expect(controlledPanel.hidden).toBe(index !== 0);
    });
  });

  it('activates tabs on click and moves selection, panel visibility, and tabindex together', () => {
    const fixture = create();

    tabLabels.forEach((label, index) => {
      clickTab(fixture, label);
      const tabElements = tabs(fixture);
      expect(tabElements[index].getAttribute('aria-selected')).toBe('true');
      expect(tabElements.map(candidate => candidate.getAttribute('tabindex'))).toEqual(
        tabLabels.map((_, tabIndex) => tabIndex === index ? '0' : '-1'),
      );
      expect(panel(fixture, tabIds[index]).hidden).toBe(false);
      expect(root(fixture).querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(1);
    });
  });

  it('supports ArrowRight and ArrowLeft with wrapping, automatic activation, and focus movement', () => {
    const fixture = create();

    pressKey(fixture, tab(fixture, 'CAST'), 'ArrowRight');
    expect(tab(fixture, 'CREW').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab(fixture, 'CREW'));

    pressKey(fixture, tab(fixture, 'CREW'), 'ArrowLeft');
    expect(tab(fixture, 'CAST').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab(fixture, 'CAST'));

    pressKey(fixture, tab(fixture, 'CAST'), 'ArrowLeft');
    expect(tab(fixture, 'GENRES').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab(fixture, 'GENRES'));

    pressKey(fixture, tab(fixture, 'GENRES'), 'ArrowRight');
    expect(tab(fixture, 'CAST').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab(fixture, 'CAST'));
  });

  it('supports Home and End and ignores unrelated keys', () => {
    const fixture = create();

    const endEvent = pressKey(fixture, tab(fixture, 'CAST'), 'End');
    expect(endEvent.defaultPrevented).toBe(true);
    expect(tab(fixture, 'GENRES').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab(fixture, 'GENRES'));

    const homeEvent = pressKey(fixture, tab(fixture, 'GENRES'), 'Home');
    expect(homeEvent.defaultPrevented).toBe(true);
    expect(tab(fixture, 'CAST').getAttribute('aria-selected')).toBe('true');

    const otherEvent = pressKey(fixture, tab(fixture, 'CAST'), 'Enter');
    expect(otherEvent.defaultPrevented).toBe(false);
    expect(tab(fixture, 'CAST').getAttribute('aria-selected')).toBe('true');
  });

  it('initially limits cast to 12 and toggles the full cast with an expanded state', () => {
    const fixture = create();
    const castLinks = () => root(fixture).querySelectorAll('.cast-panel .person-pill');
    const toggle = root(fixture).querySelector<HTMLButtonElement>('.cast-toggle')!;
    const list = root(fixture).querySelector('.cast-list')!;

    expect(castLinks()).toHaveLength(12);
    expect(text(toggle)).toBe('Show all');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(list.id);

    toggle.click();
    fixture.detectChanges();
    expect(castLinks()).toHaveLength(14);
    expect(text(toggle)).toBe('Show less');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(text(castLinks()[13])).toContain('Actor 14');

    toggle.click();
    fixture.detectChanges();
    expect(castLinks()).toHaveLength(12);
    expect(text(toggle)).toBe('Show all');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('uses person routes and exposes character text without rendering a headshot carousel', () => {
    const fixture = create();
    const firstPerson = root(fixture).querySelector<HTMLAnchorElement>('.cast-panel .person-pill')!;

    expect(firstPerson.getAttribute('href')).toBe('/person/1');
    expect(text(firstPerson)).toContain('Actor 1');
    expect(text(firstPerson.querySelector('.sr-only'))).toContain('character: Character 1');
    expect(text(firstPerson.querySelector('.person-tooltip'))).toBe('Character 1');
    expect(root(fixture).querySelectorAll('.cast-panel img')).toHaveLength(0);
    expect(root(fixture).querySelector('.cast-panel .cast-row')).toBeNull();

    firstPerson.focus();
    expect(document.activeElement).toBe(firstPerson);
  });

  it('omits incomplete cast credits and renders a clean cast empty state', () => {
    const fixture = create({
      cast: [
        { id: null, name: 'Missing ID', character: null, profileUrl: null },
        { id: 99, name: null, character: null, profileUrl: null },
      ],
    });

    expect(root(fixture).querySelectorAll('.cast-panel .person-pill')).toHaveLength(0);
    expect(root(fixture).querySelector('a[href="/person/null"]')).toBeNull();
    expect(text(panel(fixture, 'cast'))).toContain('No cast information available.');
    expect(root(fixture).querySelector('.cast-toggle')).toBeNull();
  });

  it('renders each nonempty crew group with person links and job/department context', () => {
    const fixture = create();
    clickTab(fixture, 'CREW');

    const groups = root(fixture).querySelectorAll('.crew-group');
    expect(groups).toHaveLength(2);
    expect(text(panel(fixture, 'crew'))).toContain('Director');
    expect(text(panel(fixture, 'crew'))).toContain('Writer');
    expect(text(panel(fixture, 'crew'))).not.toContain('Composer');

    const links = root(fixture).querySelectorAll<HTMLAnchorElement>('.crew-link');
    expect(links[0].getAttribute('href')).toBe('/person/7');
    expect(links[1].getAttribute('href')).toBe('/person/8');
    expect(text(groups[0])).toContain('David Fincher');
    expect(text(groups[0])).toContain('Director · Directing');
    expect(text(groups[1])).toContain('Screenplay · Writing');
  });

  it('renders a crew empty state when optional crew data is missing or empty', () => {
    const fixture = create({ crew: undefined });
    clickTab(fixture, 'CREW');

    expect(root(fixture).querySelectorAll('.crew-group')).toHaveLength(0);
    expect(text(panel(fixture, 'crew'))).toContain('No crew information available.');

    fixture.componentRef.setInput('media', media({ crew: [{ role: 'Director', members: [] }] }));
    fixture.detectChanges();
    expect(text(panel(fixture, 'crew'))).toContain('No crew information available.');
  });

  it('formats movie details and renders safe IMDb and movie TMDB external links', () => {
    const fixture = create();
    clickTab(fixture, 'DETAILS');

    const details = panel(fixture, 'details');
    expect(text(details.querySelector('.runtime-value'))).toBe('2h 19m');
    expect(text(details)).toContain('Released');
    expect(text(details)).toContain('en');
    expect(text(details)).toContain('English, German');
    expect(text(details)).toContain('United States, Germany');

    const imdb = details.querySelector<HTMLAnchorElement>('.imdb-link')!;
    const tmdb = details.querySelector<HTMLAnchorElement>('.tmdb-link')!;
    expect(imdb.getAttribute('href')).toBe('https://www.imdb.com/title/tt0137523');
    expect(tmdb.getAttribute('href')).toBe('https://www.themoviedb.org/movie/550');
    for (const link of [imdb, tmdb]) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it.each([null, undefined, ''])('omits IMDb for a missing imdbId (%s) but always keeps TMDB', imdbId => {
    const fixture = create({ imdbId });
    clickTab(fixture, 'DETAILS');

    expect(panel(fixture, 'details').querySelector('.imdb-link')).toBeNull();
    expect(panel(fixture, 'details').querySelector('.tmdb-link')?.getAttribute('href')).toBe(
      'https://www.themoviedb.org/movie/550',
    );
  });

  it('formats TV runtime per episode and uses the TV TMDB route', () => {
    const fixture = create({ id: 1399, mediaType: 'TV', runtimeMinutes: 45 });
    clickTab(fixture, 'DETAILS');

    expect(text(panel(fixture, 'details').querySelector('.runtime-value'))).toBe('45m/episode');
    expect(panel(fixture, 'details').querySelector('.tmdb-link')?.getAttribute('href')).toBe(
      'https://www.themoviedb.org/tv/1399',
    );
  });

  it('uses readable fallbacks for missing detail metadata', () => {
    const fixture = create({
      runtimeMinutes: null,
      status: null,
      originalLanguage: null,
      spokenLanguages: undefined,
      productionCountries: [],
      imdbId: null,
    });
    clickTab(fixture, 'DETAILS');

    const values = [...panel(fixture, 'details').querySelectorAll('dd')];
    expect(values).toHaveLength(5);
    values.forEach(value => expect(text(value)).toBe('Not available'));
    expect(panel(fixture, 'details').querySelector('.tmdb-link')).not.toBeNull();
  });

  it('renders genre chips and preserves keywords in their own subsection', () => {
    const fixture = create();
    clickTab(fixture, 'GENRES');

    const genres = [...root(fixture).querySelectorAll('.genre-chip')].map(chip => text(chip));
    expect(genres).toEqual(['Drama', 'Thriller']);
    expect(text(root(fixture).querySelector('.keyword-section h3'))).toBe('Keywords');
    expect(text(root(fixture).querySelector('.keyword-chip'))).toBe('based on a novel');
  });

  it('renders genre and keyword empty states without blank panels', () => {
    const fixture = create({ genres: [], keywords: [] });
    clickTab(fixture, 'GENRES');

    expect(root(fixture).querySelectorAll('.genre-chip')).toHaveLength(0);
    expect(root(fixture).querySelectorAll('.keyword-chip')).toHaveLength(0);
    expect(text(panel(fixture, 'genres'))).toContain('No genres available.');
    expect(text(panel(fixture, 'genres'))).toContain('No keywords available.');
  });

  it('resets cast expansion when a different media input is supplied', () => {
    const fixture = create();
    const toggle = root(fixture).querySelector<HTMLButtonElement>('.cast-toggle')!;
    toggle.click();
    fixture.detectChanges();
    expect(root(fixture).querySelectorAll('.cast-panel .person-pill')).toHaveLength(14);

    fixture.componentRef.setInput('media', media({ title: 'Another Movie' }));
    fixture.detectChanges();
    expect(root(fixture).querySelectorAll('.cast-panel .person-pill')).toHaveLength(12);
    expect(text(root(fixture).querySelector('.cast-toggle'))).toBe('Show all');
  });
});
