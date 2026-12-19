import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { DiaryService } from './diary.service';
import { environment } from '../../../environments/environment';

describe('DiaryService', () => {
  let service: DiaryService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DiaryService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads dated history with page, year and exact media type params', async () => {
    const done = firstValueFrom(service.list({ page: 2, year: 2026, mediaType: 'EPISODE' }));
    const request = http.expectOne(req => req.url === `${environment.apiUrl}/diary`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('year')).toBe('2026');
    expect(request.request.params.get('mediaType')).toBe('EPISODE');
    request.flush({ page: 2, totalPages: 3, totalResults: 1, items: [{ id: 9, entryType: 'WATCH' }] });
    const response = await done;
    expect(response.items[0].entryType).toBe('WATCH');
  });

  it('omits empty filters and defaults to page one', async () => {
    const done = firstValueFrom(service.list());
    const request = http.expectOne(req => req.url === `${environment.apiUrl}/diary`);
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.has('year')).toBe(false);
    expect(request.request.params.has('mediaType')).toBe(false);
    request.flush({ page: 1, totalPages: 0, totalResults: 0, items: [] });
    await done;
  });
});
