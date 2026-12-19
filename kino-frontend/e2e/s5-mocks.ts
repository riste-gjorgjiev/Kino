import { expect, Page } from '@playwright/test';

export type PersonalState = {
  inWatchlist: boolean;
  favorite: boolean;
  rating: number | null;
  watched: boolean;
  logCount: number;
};

export type PersonalTarget = {
  mediaType: string;
  tmdbId: number;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
};

export type RatingSummary = {
  averageStars: number | null;
  totalRatings: number;
  totalWatches: number;
  totalLikes: number;
  distribution: Record<string, number>;
};

export type MediaCard = {
  id: number;
  mediaType: 'MOVIE' | 'TV' | 'PERSON';
  title: string;
  posterUrl: string | null;
  rating: number | null;
  date: string | null;
};

export type S5MockOptions = {
  initialPersonal?: Partial<PersonalState>;
  initialAnotherPersonal?: Partial<PersonalState>;
  initialTvPersonal?: Partial<PersonalState>;
  initialThirdPersonal?: Partial<PersonalState>;
  personCredits?: Array<Record<string, unknown>>;
  failWatchedCheck?: boolean;
  watchedCheckGate?: Promise<void>;
  recommendations?: MediaCard[];
  browseItems?: MediaCard[];
  searchItems?: MediaCard[];
  failFavoriteWrites?: boolean;
  favoriteWriteGate?: Promise<void>;
  batchGate?: Promise<void>;
  failLogWrites?: boolean;
};

export const movieCard = (id: number, title: string): MediaCard => ({
  id, mediaType: 'MOVIE', title, posterUrl: null, rating: 8.4, date: '1999-10-15',
});

export const anotherCard = (): MediaCard => ({
  id: 551, mediaType: 'MOVIE', title: 'Another Film', posterUrl: null, rating: 7.5, date: '2024-01-01',
});

export const thirdCard = (): MediaCard => ({
  id: 552, mediaType: 'MOVIE', title: 'Third Film', posterUrl: null, rating: 6.5, date: '2020-01-01',
});

export const personCard = (): MediaCard => ({
  id: 3, mediaType: 'PERSON', title: 'Christian Bale', posterUrl: null, rating: null, date: null,
});

export const personCredits = (): Array<Record<string, unknown>> => [
  {
    id: 550,
    mediaType: 'MOVIE',
    title: 'Fight Club',
    posterUrl: null,
    rating: 8.4,
    date: '1999-10-15',
    character: 'Narrator',
    popularity: 96.5,
    roles: [
      { creditId: '550-cast', type: 'CAST', character: 'Narrator', department: null, job: null },
      { creditId: '550-crew', type: 'CREW', character: null, department: 'Directing', job: 'Director' },
    ],
  },
  {
    id: 551,
    mediaType: 'MOVIE',
    title: 'Another Film',
    posterUrl: null,
    rating: 7.5,
    date: '2024-01-01',
    character: null,
    popularity: 72,
    roles: [
      { creditId: '551-crew', type: 'CREW', character: null, department: 'Directing', job: 'director' },
    ],
  },
  {
    id: 1396,
    mediaType: 'TV',
    title: 'Breaking Bad',
    posterUrl: null,
    rating: 9.1,
    date: '2008-01-20',
    character: 'Guest Role',
    popularity: 88,
    roles: [
      { creditId: '1396-cast', type: 'CAST', character: 'Guest Role', department: null, job: null },
      { creditId: '1396-crew', type: 'CREW', character: null, department: 'Directing', job: 'Director' },
    ],
  },
  {
    id: 552,
    mediaType: 'MOVIE',
    title: 'Third Film',
    posterUrl: null,
    rating: 6.5,
    date: null,
    character: null,
    popularity: null,
    roles: [
      { creditId: '552-crew', type: 'CREW', character: null, department: 'Production', job: 'Producer' },
    ],
  },
];

export const emptyPersonal = (): PersonalState => ({
  inWatchlist: false,
  favorite: false,
  rating: null,
  watched: false,
  logCount: 0,
});

export const emptySummary = (): RatingSummary => ({
  averageStars: null,
  totalRatings: 0,
  totalWatches: 0,
  totalLikes: 0,
  distribution: Object.fromEntries(Array.from({ length: 10 }, (_, index) => [String(index + 1), 0])),
});

export function targetKey(target: PersonalTarget): string {
  return target.mediaType === 'EPISODE'
    ? `EPISODE:${target.tmdbId}:${target.seasonNumber}:${target.episodeNumber}`
    : `${target.mediaType}:${target.tmdbId}`;
}

function fakeAccessToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString('base64url');
  return `header.${payload}.signature`;
}

const authResponse = () => ({
  accessToken: fakeAccessToken(),
  refreshToken: 'refresh-token',
  expiresInSeconds: 900,
  refreshExpiresInSeconds: 2592000,
  user: {
    id: 1,
    email: 'test@example.com',
    displayName: 'Test User',
    role: 'USER',
    createdAt: '2026-01-01T00:00:00Z',
  },
});

const publicReview = {
  id: 901,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 550,
  authorId: 7,
  authorDisplayName: 'Public Reviewer',
  body: 'A public review',
  score: 9,
  ratingStars: 4.5,
  watchedOn: '2026-12-17',
  rewatch: false,
  createdAt: '2026-12-17T20:00:00Z',
  updatedAt: '2026-12-17T20:00:00Z',
  mine: false,
  detailId: 550,
  seasonNumber: null,
  episodeNumber: null,
  entryType: 'REVIEW',
  title: 'Fight Club',
  subtitle: null,
  posterUrl: null,
  releaseDate: '1999-10-15',
  releaseYear: 1999,
  liked: null,
};

function recalcRatings(summary: RatingSummary): void {
  const entries = Object.entries(summary.distribution);
  summary.totalRatings = entries.reduce((total, [, count]) => total + count, 0);
  const scoreTotal = entries.reduce((total, [score, count]) => total + Number(score) * count, 0);
  summary.averageStars = summary.totalRatings ? scoreTotal / summary.totalRatings / 2 : null;
}

function detailsFor(target: PersonalTarget, title: string, personal: PersonalState | null) {
  const cast = Array.from({ length: 13 }, (_, index) => ({
    id: 100 + index,
    name: index === 0 ? 'Edward Norton' : `Cast Member ${index + 1}`,
    character: index === 0 ? 'Narrator' : `Character ${index + 1}`,
    profileUrl: null,
  }));
  return {
    id: target.tmdbId,
    mediaType: target.mediaType === 'TV' ? 'TV' : 'MOVIE',
    title,
    tagline: 'Mischief. Mayhem. Soap.',
    overview: 'A full S5 details overview.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.4,
    date: target.tmdbId === 551 ? '2024-01-01' : '1999-10-15',
    genres: ['Drama', 'Thriller'],
    runtimeMinutes: 139,
    status: 'Released',
    originalLanguage: 'en',
    creator: null,
    directors: ['David Fincher'],
    crew: [
      {
        role: 'Director',
        members: [{ id: 10, name: 'David Fincher', job: 'Director', department: 'Directing', profileUrl: null }],
      },
      {
        role: 'Writer',
        members: [{ id: 11, name: 'Jim Uhls', job: 'Screenplay', department: 'Writing', profileUrl: null }],
      },
      {
        role: 'Cinematography',
        members: [{ id: 12, name: 'Jeff Cronenweth', job: 'Director of Photography', department: 'Camera', profileUrl: null }],
      },
    ],
    spokenLanguages: ['English', 'German'],
    productionCountries: ['United States', 'Germany'],
    imdbId: 'tt0137523',
    cast,
    videos: [],
    keywords: [{ id: 1, name: 'based on novel' }, { id: 2, name: 'support group' }],
    recommendations: [],
    personal,
  };
}

/**
 * Stateful S5 API double. Only the exact public summary GET is exempt from the
 * private-path check; personal batch and every write still require a bearer token.
 */
export async function mockS5Api(page: Page, options: S5MockOptions = {}) {
  const movieTarget: PersonalTarget = { mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null };
  const anotherTarget: PersonalTarget = { mediaType: 'MOVIE', tmdbId: 551, seasonNumber: null, episodeNumber: null };
  const tvTarget: PersonalTarget = { mediaType: 'TV', tmdbId: 1396, seasonNumber: null, episodeNumber: null };
  const episodeTarget: PersonalTarget = { mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2 };
  const knownTargets = new Map<string, PersonalTarget>();
  const personals: Record<string, PersonalState> = {};
  const remember = (target: PersonalTarget): PersonalTarget => {
    const normalized: PersonalTarget = {
      mediaType: target.mediaType,
      tmdbId: Number(target.tmdbId),
      seasonNumber: target.seasonNumber ?? null,
      episodeNumber: target.episodeNumber ?? null,
    };
    const key = targetKey(normalized);
    if (!knownTargets.has(key)) knownTargets.set(key, normalized);
    if (!personals[key]) personals[key] = emptyPersonal();
    return knownTargets.get(key)!;
  };
  remember(movieTarget);
  remember(anotherTarget);
  remember({ mediaType: 'MOVIE', tmdbId: 552 });
  remember(tvTarget);
  remember(episodeTarget);
  personals[targetKey(movieTarget)] = { ...emptyPersonal(), ...options.initialPersonal };
  personals[targetKey(anotherTarget)] = { ...emptyPersonal(), ...options.initialAnotherPersonal };
  personals[targetKey(tvTarget)] = { ...emptyPersonal(), ...options.initialTvPersonal };
  personals[targetKey({ mediaType: 'MOVIE', tmdbId: 552 })] = {
    ...emptyPersonal(), ...options.initialThirdPersonal,
  };

  const initialMovieSummary = emptySummary();
  initialMovieSummary.distribution['6'] = 1;
  initialMovieSummary.distribution['8'] = 1;
  initialMovieSummary.totalWatches = 3;
  initialMovieSummary.totalLikes = 1;
  recalcRatings(initialMovieSummary);
  const initialTvSummary = emptySummary();
  initialTvSummary.distribution['9'] = 1;
  initialTvSummary.totalWatches = 2;
  recalcRatings(initialTvSummary);

  const state = {
    personals,
    summaries: {
      [targetKey(movieTarget)]: initialMovieSummary,
      [targetKey(tvTarget)]: initialTvSummary,
    } as Record<string, RatingSummary>,
    reviews: [publicReview] as Array<Record<string, unknown>>,
    diary: [] as Array<Record<string, unknown>>,
    pins: Array.from({ length: 4 }, (_, index) => ({
      slotPosition: index + 1,
      favoriteItemId: null,
      itemType: null,
      mediaType: null,
      tmdbId: null,
      detailId: null,
      title: null,
      subtitle: null,
      posterUrl: null,
      releaseDate: null,
      releaseYear: null,
    })) as Array<Record<string, unknown>>,
    watchlistCount: Object.values(personals).filter(personal => personal.inWatchlist).length,
    favoriteCount: Object.values(personals).filter(personal => personal.favorite).length,
    batchRequests: [] as Array<{ targets: PersonalTarget[] }>,
    summaryRequests: [] as string[],
    logRequests: [] as Array<Record<string, unknown>>,
    ratingRequests: [] as Array<Record<string, unknown>>,
    watchedRequests: [] as Array<Record<string, unknown>>,
    watchedCheckRequests: [] as Array<{ mediaType: string; tmdbIds: number[] }>,
    favoriteRequests: [] as Array<Record<string, unknown>>,
    watchlistRequests: [] as Array<Record<string, unknown>>,
    watchlistCountRequests: 0,
    favoriteCountRequests: 0,
  };

  const personalFor = (target: PersonalTarget): PersonalState => personals[targetKey(remember(target))];
  const titleFor = (target: PersonalTarget): string => {
    if (target.mediaType === 'EPISODE') return 'Breaking Bad — Episode Two';
    if (target.mediaType === 'TV') return 'Breaking Bad';
    if (target.tmdbId === 551) return 'Another Film';
    if (target.tmdbId === 552) return 'Third Film';
    return 'Fight Club';
  };
  const snapshotFor = (target: PersonalTarget) => ({
    title: titleFor(target),
    subtitle: target.mediaType === 'EPISODE' ? 'S1E2' : null,
    posterUrl: null,
    releaseDate: target.tmdbId === 551 ? '2024-01-01' : target.mediaType === 'TV' || target.mediaType === 'EPISODE' ? '2008-01-20' : '1999-10-15',
    rating: 8.4,
  });
  const baseIdFor = (target: PersonalTarget): number => {
    if (target.mediaType === 'EPISODE') return 3_000_000 + target.tmdbId * 100 + Number(target.seasonNumber) * 10 + Number(target.episodeNumber);
    if (target.mediaType === 'TV') return 2_000_000 + target.tmdbId * 10;
    return target.tmdbId * 10;
  };
  const idsFor = (target: PersonalTarget) => {
    const personal = personalFor(target);
    const base = baseIdFor(target);
    return {
      watchlistItemId: personal.inWatchlist ? base + 1 : null,
      favoriteItemId: personal.favorite ? base + 2 : null,
      ratingId: personal.rating != null ? base + 3 : null,
    };
  };
  const summaryFor = (target: PersonalTarget): RatingSummary | null => {
    if (target.mediaType !== 'MOVIE' && target.mediaType !== 'TV') return null;
    if (target.seasonNumber != null || target.episodeNumber != null) return null;
    return state.summaries[targetKey(target)] ?? null;
  };
  const changeRating = (target: PersonalTarget, before: number | null, after: number | null): void => {
    const summary = summaryFor(target);
    if (!summary || before === after) return;
    if (before != null) {
      summary.distribution[String(before)] = Math.max(0, (summary.distribution[String(before)] ?? 0) - 1);
    }
    if (after != null) summary.distribution[String(after)] = (summary.distribution[String(after)] ?? 0) + 1;
    recalcRatings(summary);
  };
  const changeWatchlist = (before: boolean, after: boolean): void => {
    if (before === after) return;
    state.watchlistCount = Math.max(0, state.watchlistCount + (after ? 1 : -1));
  };
  const changeFavorite = (target: PersonalTarget, before: boolean, after: boolean): void => {
    if (before === after) return;
    state.favoriteCount = Math.max(0, state.favoriteCount + (after ? 1 : -1));
    const summary = summaryFor(target);
    if (summary) summary.totalLikes = Math.max(0, summary.totalLikes + (after ? 1 : -1));
    if (!after) removePinsFor(target);
  };
  const findRow = (kind: 'watchlistItemId' | 'favoriteItemId' | 'ratingId', id: number) =>
    Array.from(knownTargets.values()).find(target => idsFor(target)[kind] === id);
  const entryFor = (target: PersonalTarget, kind: 'watchlist' | 'favorite' | 'rating', score?: number) => ({
    id: idsFor(target)[kind === 'watchlist' ? 'watchlistItemId' : kind === 'favorite' ? 'favoriteItemId' : 'ratingId'],
    itemType: target.mediaType,
    mediaType: target.mediaType === 'EPISODE' ? 'TV' : target.mediaType,
    tmdbId: target.tmdbId,
    ...snapshotFor(target),
    ...(kind === 'rating'
      ? { score, ratedAt: '2026-12-19T00:00:00Z' }
      : { addedAt: '2026-12-19T00:00:00Z' }),
    detailId: target.tmdbId,
    seasonNumber: target.seasonNumber ?? null,
    episodeNumber: target.episodeNumber ?? null,
  });
  const emptyPin = (slotPosition: number) => ({
    slotPosition, favoriteItemId: null, itemType: null, mediaType: null, tmdbId: null,
    detailId: null, title: null, subtitle: null, posterUrl: null, releaseDate: null, releaseYear: null,
  });
  const removePinsFor = (target: PersonalTarget): void => {
    state.pins = state.pins.map(pin => pin['tmdbId'] === target.tmdbId
      && pin['itemType'] === target.mediaType ? emptyPin(Number(pin['slotPosition'])) : pin);
  };
  const pageFor = (items: unknown[], url: URL) => {
    const page = Math.max(1, Number(url.searchParams.get('page') ?? '1') || 1);
    const pageSize = 20;
    return {
      page,
      totalPages: Math.ceil(items.length / pageSize),
      totalResults: items.length,
      items: items.slice((page - 1) * pageSize, page * pageSize),
    };
  };
  const profileSummary = () => {
    const allPersonals = Object.values(personals);
    const ratings = allPersonals.map(personal => personal.rating).filter((rating): rating is number => rating != null);
    const distribution = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [String(index + 1), 0]));
    for (const rating of ratings) distribution[String(rating)] = (distribution[String(rating)] ?? 0) + 1;
    const average = ratings.length ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length / 2 : null;
    const year = String(new Date().getFullYear());
    return {
      watchlistCount: state.watchlistCount,
      likesCount: state.favoriteCount,
      ratingsCount: ratings.length,
      reviewsCount: state.reviews.filter(review => review['mine'] === true && review['entryType'] === 'REVIEW').length,
      watchedCount: allPersonals.filter(personal => personal.watched).length,
      watchedThisYearCount: state.diary.filter(entry => String(entry['watchedOn'] ?? '').startsWith(year)).length,
      averageStars: average == null ? null : Math.round(average * 10) / 10,
      ratingDistribution: distribution,
      pinnedFavorites: state.pins,
    };
  };
  const watchedEntryFor = (target: PersonalTarget) => {
    const personal = personalFor(target);
    const snapshot = snapshotFor(target);
    const related = state.diary.filter(entry => entry['itemType'] === target.mediaType
      && Number(entry['tmdbId']) === target.tmdbId
      && (entry['seasonNumber'] ?? null) === (target.seasonNumber ?? null)
      && (entry['episodeNumber'] ?? null) === (target.episodeNumber ?? null));
    return {
      id: baseIdFor(target),
      itemType: target.mediaType,
      mediaType: target.mediaType === 'EPISODE' ? 'TV' : target.mediaType,
      tmdbId: target.tmdbId,
      ...snapshot,
      watchedOn: String(related[0]?.['watchedOn'] ?? '2026-12-19'),
      watchedAt: '2026-12-19T00:00:00Z',
      detailId: target.tmdbId,
      seasonNumber: target.seasonNumber ?? null,
      episodeNumber: target.episodeNumber ?? null,
      hasReview: state.reviews.some(review => review['itemType'] === target.mediaType
        && Number(review['tmdbId']) === target.tmdbId
        && (review['seasonNumber'] ?? null) === (target.seasonNumber ?? null)
        && (review['episodeNumber'] ?? null) === (target.episodeNumber ?? null)
        && review['entryType'] === 'REVIEW'),
      personal,
    };
  };
  const paged = (items: unknown[]) => ({ page: 1, totalPages: 1, totalResults: items.length, items });
  const recommendations = options.recommendations ?? [movieCard(550, 'Fight Club'), anotherCard()];
  const browseItems = options.browseItems ?? [movieCard(550, 'Fight Club'), anotherCard(), thirdCard()];
  const searchItems = options.searchItems ?? [movieCard(550, 'Fight Club'), anotherCard(), personCard()];

  await page.route('**/api/**', async route => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, '');
    const authorised = request.headers()['authorization']?.startsWith('Bearer ') ?? false;
    const json = (body: unknown, status = 200) => route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
    const body = method === 'POST' || method === 'PUT'
      ? JSON.parse(request.postData() ?? '{}') as Record<string, unknown>
      : {};
    const normalizeTarget = (value: Record<string, unknown>): PersonalTarget => remember({
      mediaType: String(value['mediaType']),
      tmdbId: Number(value['tmdbId']),
      seasonNumber: value['seasonNumber'] == null || value['seasonNumber'] === '' ? null : Number(value['seasonNumber']),
      episodeNumber: value['episodeNumber'] == null || value['episodeNumber'] === '' ? null : Number(value['episodeNumber']),
    });

    if (path === '/auth/login' || path === '/auth/register' || path === '/auth/refresh') {
      return json(authResponse());
    }
    if (path === '/auth/logout') {
      if (!authorised) return json({ status: 401, message: 'Authentication required' }, 401);
      return route.fulfill({ status: 204, body: '' });
    }

    const publicSummary = method === 'GET'
      && /^\/ratings\/(MOVIE|TV)\/\d+\/summary$/.test(path);
    const privatePath = path.startsWith('/watchlist')
      || path.startsWith('/favorites')
      || (path.startsWith('/ratings') && !publicSummary)
      || path === '/personal'
      || path.startsWith('/personal/')
      || path.startsWith('/profile')
      || path.startsWith('/diary')
      || path.startsWith('/watched')
      || path.startsWith('/logs')
      || path === '/home/activity'
      || path === '/reviews/mine'
      || path === '/reviews/count'
      || (path === '/reviews' && method !== 'GET');
    if (privatePath && !authorised) {
      return json({ status: 401, message: 'Authentication required' }, 401);
    }

    if (publicSummary) {
      state.summaryRequests.push(path);
      const target = remember({
        mediaType: path.split('/')[2],
        tmdbId: Number(path.split('/')[3]),
      });
      return json(summaryFor(target) ?? emptySummary());
    }
    if (path === '/watchlist/count' && method === 'GET') {
      state.watchlistCountRequests++;
      return json({ count: state.watchlistCount });
    }
    if (path === '/favorites/count' && method === 'GET') {
      state.favoriteCountRequests++;
      return json({ count: state.favoriteCount });
    }
    if (path === '/profile/summary' && method === 'GET') return json(profileSummary());
    const pinMatch = path.match(/^\/profile\/favorites\/(\d+)$/);
    if (pinMatch && method === 'PUT') {
      const slot = Number(pinMatch[1]);
      if (slot < 1 || slot > 4) return json({ message: 'Invalid pin slot' }, 400);
      const target = findRow('favoriteItemId', Number(body['favoriteItemId']));
      if (!target || (target.mediaType !== 'MOVIE' && target.mediaType !== 'TV')) {
        return json({ message: 'Choose a current movie or TV Like' }, 400);
      }
      const duplicate = state.pins.some(pin => pin['slotPosition'] !== slot
        && pin['tmdbId'] === target.tmdbId && pin['itemType'] === target.mediaType);
      if (duplicate) return json({ message: 'This title is already pinned in another slot' }, 409);
      const snapshot = snapshotFor(target);
      const pinned = {
        slotPosition: slot,
        favoriteItemId: Number(body['favoriteItemId']),
        itemType: target.mediaType,
        mediaType: target.mediaType,
        tmdbId: target.tmdbId,
        detailId: target.tmdbId,
        title: snapshot.title,
        subtitle: snapshot.subtitle,
        posterUrl: snapshot.posterUrl,
        releaseDate: snapshot.releaseDate,
        releaseYear: Number(snapshot.releaseDate?.slice(0, 4)) || null,
      };
      state.pins[slot - 1] = pinned;
      return json(pinned);
    }
    if (pinMatch && method === 'DELETE') {
      const slot = Number(pinMatch[1]);
      if (slot < 1 || slot > 4) return json({ message: 'Invalid pin slot' }, 400);
      state.pins[slot - 1] = emptyPin(slot);
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/watchlist' && method === 'GET') {
      let items = Array.from(knownTargets.values())
        .filter(target => personalFor(target).inWatchlist)
        .map(target => entryFor(target, 'watchlist'));
      const itemType = url.searchParams.get('itemType');
      if (itemType) items = items.filter(item => item.itemType === itemType);
      const sortBy = url.searchParams.get('sortBy') ?? 'added';
      const direction = url.searchParams.get('sortOrder') === 'asc' ? 1 : -1;
      items.sort((left, right) => {
        const a = sortBy === 'title' ? left.title : sortBy === 'releaseDate' ? left.releaseDate : sortBy === 'rating' ? left.rating : left.addedAt;
        const b = sortBy === 'title' ? right.title : sortBy === 'releaseDate' ? right.releaseDate : sortBy === 'rating' ? right.rating : right.addedAt;
        return String(a ?? '').localeCompare(String(b ?? '')) * direction;
      });
      return json(pageFor(items, url));
    }
    if (path === '/favorites' && method === 'GET') {
      const items = Array.from(knownTargets.values())
        .filter(target => personalFor(target).favorite)
        .map(target => entryFor(target, 'favorite'));
      return json(pageFor(items, url));
    }
    if (path === '/watched/check' && method === 'POST') {
      const mediaType = String(body['mediaType'] ?? '');
      const rawIds = Array.isArray(body['tmdbIds']) ? body['tmdbIds'] : [];
      const ids = [...new Set(rawIds.map(Number))];
      if ((mediaType !== 'MOVIE' && mediaType !== 'TV')
        || ids.some(id => !Number.isInteger(id) || id <= 0)
        || ids.length > 500) {
        return json({ message: 'Invalid watched check request' }, 400);
      }
      state.watchedCheckRequests.push({ mediaType, tmdbIds: ids });
      if (options.watchedCheckGate) await options.watchedCheckGate;
      if (options.failWatchedCheck) return json({ message: 'Watched check failed' }, 500);
      const watchedTmdbIds = ids.filter(id => {
        const target = remember({ mediaType, tmdbId: id });
        // Deliberately read only the current parent marker. Diary rows,
        // episode markers and rewatch totals never participate in this check.
        return target.mediaType === mediaType
          && target.seasonNumber == null
          && target.episodeNumber == null
          && personalFor(target).watched;
      });
      return json({ mediaType, watchedTmdbIds });
    }
    if (path === '/watched' && method === 'GET') {
      let items = Array.from(knownTargets.values())
        .filter(target => personalFor(target).watched)
        .map(watchedEntryFor);
      const mediaType = url.searchParams.get('mediaType');
      if (mediaType) items = items.filter(item => item.itemType === mediaType);
      const minRating = Number(url.searchParams.get('minRating'));
      if (url.searchParams.has('minRating')) items = items.filter(item => (item.personal.rating ?? 0) >= minRating);
      const sortBy = url.searchParams.get('sortBy') ?? 'recent';
      const direction = url.searchParams.get('sortOrder') === 'asc' ? 1 : -1;
      items.sort((left, right) => {
        const a = sortBy === 'title' ? left.title : sortBy === 'releaseDate' ? left.releaseDate : sortBy === 'rating' ? left.personal.rating : left.watchedAt;
        const b = sortBy === 'title' ? right.title : sortBy === 'releaseDate' ? right.releaseDate : sortBy === 'rating' ? right.personal.rating : right.watchedAt;
        return String(a ?? '').localeCompare(String(b ?? '')) * direction;
      });
      return json(pageFor(items, url));
    }
    if (path === '/diary' && method === 'GET') {
      let items = [...state.diary];
      const year = url.searchParams.get('year');
      const mediaType = url.searchParams.get('mediaType');
      if (year) items = items.filter(entry => String(entry['watchedOn'] ?? '').startsWith(year));
      if (mediaType) items = items.filter(entry => entry['itemType'] === mediaType);
      items.sort((left, right) => String(right['watchedOn'] ?? '').localeCompare(String(left['watchedOn'] ?? '')));
      return json(pageFor(items, url));
    }
    if (path === '/reviews/mine' && method === 'GET') {
      const items = state.reviews.filter(review => review['mine'] === true && review['entryType'] === 'REVIEW');
      items.sort((left, right) => String(right['watchedOn'] ?? '').localeCompare(String(left['watchedOn'] ?? '')));
      return json(pageFor(items, url));
    }
    if (path === '/home/activity' && method === 'GET') return json([]);
    if (path === '/home/landing' && method === 'GET') {
      return json({
        hero: {
          id: 550,
          mediaType: 'MOVIE',
          title: 'Fight Club',
          releaseYear: 1999,
          backdropUrl: null,
          tagline: 'Mischief. Mayhem. Soap.',
          directors: ['David Fincher'],
        },
        popular: [movieCard(550, 'Fight Club'), anotherCard(), thirdCard(), {
          id: 1396, mediaType: 'TV', title: 'Breaking Bad', posterUrl: null, rating: 9.1, date: '2008-01-20',
        }],
      });
    }
    if (path === '/movies/trending' || path === '/tv/trending') return json(paged([]));
    if (path === '/movies/genres' || path === '/tv/genres') {
      return json([{ id: 878, name: 'Science Fiction' }, { id: 28, name: 'Action' }]);
    }
    if (path === '/movies/browse' && method === 'GET') return json(paged(browseItems));
    if (path === '/tv/browse' && method === 'GET') return json(paged([]));
    if (path === '/reviews/recent' && method === 'GET') return json([]);
    if (path === '/search/all' && method === 'GET') return json(paged(searchItems));
    if (path === '/search/movie' && method === 'GET') return json(paged(searchItems.filter(item => item.mediaType === 'MOVIE')));
    if (path === '/search/tv' && method === 'GET') return json(paged([]));

    const movieMatch = path.match(/^\/movies\/(\d+)$/);
    if (movieMatch && method === 'GET') {
      const target = remember({ mediaType: 'MOVIE', tmdbId: Number(movieMatch[1]) });
      const details = detailsFor(target, titleFor(target), authorised ? personalFor(target) : null);
      return json({ ...details, recommendations: target.tmdbId === 550 ? recommendations : [] });
    }
    const tvMatch = path.match(/^\/tv\/(\d+)$/);
    if (tvMatch && method === 'GET') {
      const target = remember({ mediaType: 'TV', tmdbId: Number(tvMatch[1]) });
      return json(detailsFor(target, titleFor(target), authorised ? personalFor(target) : null));
    }
    if (/^\/tv\/\d+\/seasons/.test(path) && method === 'GET') return json([]);
    const personMatch = path.match(/^\/person\/(\d+)$/);
    if (personMatch && method === 'GET') {
      const id = Number(personMatch[1]);
      return json({
        id,
        name: id === 3 ? 'Christian Bale' : `Person ${id}`,
        biography: 'An actor and director with a full, aggregated filmography.',
        profileUrl: null,
        birthday: '1974-01-30',
        deathday: null,
        placeOfBirth: 'Wales',
        alsoKnownAs: ['Chris Bale'],
        knownForDepartment: 'Acting',
        credits: options.personCredits ?? personCredits(),
      });
    }

    if (path === '/personal/batch' && method === 'POST') {
      const batch = body as unknown as { targets: Array<Record<string, unknown>> };
      if ((batch.targets ?? []).length > 50) return json({ message: 'At most 50 targets are allowed' }, 400);
      const targets = (batch.targets ?? []).map(normalizeTarget);
      state.batchRequests.push({ targets });
      if (options.batchGate) await options.batchGate;
      return json({
        items: targets.map(target => ({
          target,
          personal: personalFor(target),
          ...idsFor(target),
        })),
      });
    }
    if (path === '/personal' && method === 'GET') {
      const target = normalizeTarget(Object.fromEntries(url.searchParams.entries()));
      return json({ target, snapshot: snapshotFor(target), personal: personalFor(target) });
    }
    if (path === '/reviews' && method === 'GET') {
      const mediaType = url.searchParams.get('mediaType');
      const tmdbId = Number(url.searchParams.get('tmdbId'));
      const seasonNumber = url.searchParams.has('seasonNumber') ? Number(url.searchParams.get('seasonNumber')) : null;
      const episodeNumber = url.searchParams.has('episodeNumber') ? Number(url.searchParams.get('episodeNumber')) : null;
      const items = state.reviews.filter(review => review['itemType'] === mediaType
        && review['detailId'] === tmdbId
        && (review['seasonNumber'] ?? null) === seasonNumber
        && (review['episodeNumber'] ?? null) === episodeNumber);
      const scores = items.map(review => review['score']).filter((score): score is number => typeof score === 'number');
      return json({
        ...paged(items),
        summary: {
          count: items.length,
          averageScore: scores.length ? scores.reduce((total, score) => total + score, 0) / scores.length : null,
        },
      });
    }

    if (path === '/logs' && method === 'POST') {
      state.logRequests.push(body);
      if (options.failLogWrites) return json({ message: 'Log failed' }, 400);
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = { ...personal };
      const reviewBody = String(body['reviewBody'] ?? '').trim();
      const createsDiary = !!body['watchedOn'] || reviewBody.length > 0;
      personal.watched = true;
      personal.inWatchlist = false;
      if (createsDiary) personal.logCount += 1;
      if (body['rating'] != null) personal.rating = Number(body['rating']);
      else if (body['clearRating']) personal.rating = null;
      if (body['favorite'] != null) personal.favorite = !!body['favorite'];
      changeWatchlist(before.inWatchlist, personal.inWatchlist);
      changeFavorite(target, before.favorite, personal.favorite);
      changeRating(target, before.rating, personal.rating);
      const summary = summaryFor(target);
      if (summary && createsDiary) summary.totalWatches += 1;

      const entryType = reviewBody ? 'REVIEW' : 'WATCH';
      let diaryEntry = null;
      if (createsDiary) {
        diaryEntry = {
          id: Math.max(900, ...state.reviews.map(review => Number(review['id']) || 0)) + 1,
          itemType: target.mediaType,
          mediaType: target.mediaType === 'EPISODE' ? 'TV' : target.mediaType,
          tmdbId: target.tmdbId,
          authorId: 1,
          authorDisplayName: 'Test User',
          body: reviewBody,
          score: body['rating'] ?? null,
          ratingStars: personal.rating == null ? null : personal.rating / 2,
          watchedOn: body['watchedOn'] || '2026-12-19',
          rewatch: !!body['rewatch'],
          createdAt: '2026-12-19T00:00:00Z',
          updatedAt: '2026-12-19T00:00:00Z',
          mine: true,
          detailId: target.tmdbId,
          seasonNumber: target.seasonNumber ?? null,
          episodeNumber: target.episodeNumber ?? null,
          entryType,
          title: snapshotFor(target).title,
          subtitle: snapshotFor(target).subtitle,
          posterUrl: snapshotFor(target).posterUrl,
          releaseDate: snapshotFor(target).releaseDate,
          releaseYear: Number(snapshotFor(target).releaseDate?.slice(0, 4)) || null,
          liked: personal.favorite,
        };
        state.diary.push(diaryEntry);
        if (entryType === 'REVIEW') state.reviews.push(diaryEntry);
      }
      return json({
        target,
        snapshot: snapshotFor(target),
        personal,
        diaryEntry,
        diaryEntryType: createsDiary ? entryType : null,
        removedFromWatchlist: before.inWatchlist && !personal.inWatchlist,
      });
    }
    if (path === '/watched' && method === 'PUT') {
      state.watchedRequests.push(body);
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = personal.inWatchlist;
      personal.watched = true;
      if (body['removeFromWatchlist'] !== false) personal.inWatchlist = false;
      changeWatchlist(before, personal.inWatchlist);
      return json({ target, snapshot: snapshotFor(target), personal }, 201);
    }
    const watchedMatch = path.match(/^\/watched\/([^/]+)\/(\d+)$/);
    if (watchedMatch && method === 'DELETE') {
      const target = normalizeTarget({
        mediaType: watchedMatch[1],
        tmdbId: watchedMatch[2],
        seasonNumber: url.searchParams.get('seasonNumber'),
        episodeNumber: url.searchParams.get('episodeNumber'),
      });
      state.watchedRequests.push({ method: 'DELETE', target });
      personalFor(target).watched = false;
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/ratings' && method === 'PUT') {
      state.ratingRequests.push(body);
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = { ...personal };
      personal.rating = Number(body['score']);
      personal.watched = true;
      personal.inWatchlist = false;
      changeWatchlist(before.inWatchlist, personal.inWatchlist);
      changeRating(target, before.rating, personal.rating);
      return json(entryFor(target, 'rating', personal.rating), 201);
    }
    const ratingMatch = path.match(/^\/ratings\/(\d+)$/);
    if (ratingMatch && method === 'DELETE') {
      const target = findRow('ratingId', Number(ratingMatch[1]));
      if (!target) return json({ message: 'Rating not found' }, 404);
      state.ratingRequests.push({ method: 'DELETE', id: Number(ratingMatch[1]), target });
      const personal = personalFor(target);
      const before = personal.rating;
      personal.rating = null;
      changeRating(target, before, null);
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/favorites' && method === 'PUT') {
      state.favoriteRequests.push(body);
      if (options.favoriteWriteGate) await options.favoriteWriteGate;
      if (options.failFavoriteWrites) return json({ message: 'Like failed' }, 500);
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = personal.favorite;
      personal.favorite = true;
      changeFavorite(target, before, true);
      return json(entryFor(target, 'favorite'), 201);
    }
    const favoriteMatch = path.match(/^\/favorites\/(\d+)$/);
    if (favoriteMatch && method === 'DELETE') {
      const target = findRow('favoriteItemId', Number(favoriteMatch[1]));
      if (!target) return json({ message: 'Favorite not found' }, 404);
      state.favoriteRequests.push({ method: 'DELETE', id: Number(favoriteMatch[1]), target });
      if (options.favoriteWriteGate) await options.favoriteWriteGate;
      if (options.failFavoriteWrites) return json({ message: 'Like failed' }, 500);
      const personal = personalFor(target);
      const before = personal.favorite;
      personal.favorite = false;
      changeFavorite(target, before, false);
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/watchlist' && method === 'PUT') {
      state.watchlistRequests.push(body);
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = personal.inWatchlist;
      personal.inWatchlist = true;
      changeWatchlist(before, true);
      return json(entryFor(target, 'watchlist'), before ? 200 : 201);
    }
    const watchlistMatch = path.match(/^\/watchlist\/(\d+)$/);
    if (watchlistMatch && method === 'DELETE') {
      const target = findRow('watchlistItemId', Number(watchlistMatch[1]));
      if (!target) return json({ message: 'Watchlist row not found' }, 404);
      state.watchlistRequests.push({ method: 'DELETE', id: Number(watchlistMatch[1]), target });
      const personal = personalFor(target);
      const before = personal.inWatchlist;
      personal.inWatchlist = false;
      changeWatchlist(before, false);
      return route.fulfill({ status: 204, body: '' });
    }

    return json({ message: `Unmocked ${method} ${path}` }, 404);
  });

  return state;
}

export async function signIn(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
}

export function posterCard(page: Page, titleYear: string) {
  return page.locator('app-media-poster-card').filter({
    has: page.getByRole('link', { name: `View ${titleYear}`, exact: true }),
  });
}

export function summaryReads(state: { summaryRequests: string[] }, path: string): number {
  return state.summaryRequests.filter(request => request === path).length;
}
