import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Activity } from './activity';
import { KinoApiService } from '../../kino-api.service';
import { HomeActivityDto } from '../../core/models/home.models';
import { LogModalService } from '../../core/logs/log-modal.service';

const activity: HomeActivityDto = {
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 550,
  detailId: 550,
  title: 'Fight Club',
  subtitle: null,
  posterUrl: null,
  releaseDate: '1999-10-15',
  activityType: 'REVIEW',
  activityAt: '2026-12-19T10:00:00Z',
  score: 9,
  seasonNumber: null,
  episodeNumber: null,
};

describe('Activity', () => {
  let fixture: ComponentFixture<Activity>;
  let api: { homeActivity: ReturnType<typeof vi.fn> };

  async function setup(): Promise<void> {
    api = { homeActivity: vi.fn(() => of([activity])) };
    await TestBed.configureTestingModule({
      imports: [Activity],
      providers: [provideRouter([]), { provide: KinoApiService, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(Activity);
    fixture.detectChanges();
  }

  it('renders recent ratings and reviews', async () => {
    await setup();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Fight Club');
    expect(element.textContent).toContain('Reviewed');
    expect(element.textContent).toContain('4.5 ★');
    expect(element.querySelectorAll('.activity-row')).toHaveLength(1);
  });

  it('opens the title-first log flow from the header button', async () => {
    await setup();
    const logModal = TestBed.inject(LogModalService);

    fixture.componentInstance.openLog();

    expect(logModal.request()).toEqual({ target: null, snapshot: null, personal: null });
  });

  it('shows a retry state when activity fails', async () => {
    api = { homeActivity: vi.fn(() => throwError(() => new Error('offline'))) };
    await TestBed.configureTestingModule({
      imports: [Activity],
      providers: [provideRouter([]), { provide: KinoApiService, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(Activity);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Unable to load activity');
  });
});
