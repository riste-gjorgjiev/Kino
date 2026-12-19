package mk.ukim.finki.wp.kino.personal;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchEntryDto;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchResponseDto;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PersonalStateServiceTest {
    private static final long USER_ID = 7L;

    @Mock private WatchlistItemRepository watchlistRepository;
    @Mock private FavoriteItemRepository favoriteRepository;
    @Mock private RatingRepository ratingRepository;
    @Mock private WatchedItemRepository watchedRepository;
    @Mock private ReviewRepository reviewRepository;

    private PersonalStateService service;

    @BeforeEach
    void setUp() {
        service = new PersonalStateService(watchlistRepository, favoriteRepository,
                ratingRepository, watchedRepository, reviewRepository);
    }

    @Test
    void batchDeduplicatesInRequestOrderAndMatchesEveryFullTargetExactly() {
        MediaTargetDto movie = target(MediaItemType.MOVIE, 550L, null, null);
        MediaTargetDto tv = target(MediaItemType.TV, 1396L, null, null);
        MediaTargetDto episode = target(MediaItemType.EPISODE, 1396L, 1, 2);
        when(watchlistRepository.findByUserIdAndTmdbIdInOrderByIdAsc(USER_ID, Set.of(550L, 1396L)))
                .thenReturn(List.of(
                        watchlist(11L, MediaItemType.MOVIE, 550L, null, null),
                        watchlist(12L, MediaItemType.TV, 1396L, null, null),
                        watchlist(99L, MediaItemType.EPISODE, 1396L, 1, 9)));
        when(favoriteRepository.findByUserIdAndTmdbIdInOrderByIdAsc(USER_ID, Set.of(550L, 1396L)))
                .thenReturn(List.of(favorite(21L, MediaItemType.MOVIE, 550L, null, null)));
        when(ratingRepository.findByUserIdAndTmdbIdInOrderByIdAsc(USER_ID, Set.of(550L, 1396L)))
                .thenReturn(List.of(
                        rating(31L, MediaItemType.TV, 1396L, null, null, 9),
                        rating(32L, MediaItemType.EPISODE, 1396L, 1, 2, 7)));
        when(watchedRepository.findByUserIdAndTmdbIdInOrderByIdAsc(USER_ID, Set.of(550L, 1396L)))
                .thenReturn(List.of(watched(MediaItemType.MOVIE, 550L, null, null)));
        when(reviewRepository.findDiaryByUserIdAndTmdbIdIn(USER_ID, Set.of(550L, 1396L)))
                .thenReturn(List.of(
                        review(MediaItemType.MOVIE, 550L, null, null, ReviewEntryType.REVIEW),
                        review(MediaItemType.MOVIE, 550L, null, null, ReviewEntryType.WATCH),
                        review(MediaItemType.TV, 1396L, null, null, ReviewEntryType.WATCH),
                        review(MediaItemType.EPISODE, 1396L, 1, 2, ReviewEntryType.REVIEW),
                        review(MediaItemType.EPISODE, 1396L, 1, 9, ReviewEntryType.WATCH)));

        PersonalBatchResponseDto result = service.batch(USER_ID, List.of(movie, movie, tv, episode));

        assertEquals(3, result.items().size());
        assertEquals(List.of(movie, tv, episode), result.items().stream().map(PersonalBatchEntryDto::target).toList());

        PersonalBatchEntryDto movieState = result.items().get(0);
        assertTrue(movieState.personal().isInWatchlist());
        assertTrue(movieState.personal().isFavorite());
        assertTrue(movieState.personal().isWatched());
        assertNull(movieState.personal().getRating());
        assertEquals(2, movieState.personal().getLogCount());
        assertEquals(11L, movieState.watchlistItemId());
        assertEquals(21L, movieState.favoriteItemId());
        assertNull(movieState.ratingId());

        PersonalBatchEntryDto tvState = result.items().get(1);
        assertTrue(tvState.personal().isInWatchlist());
        assertFalse(tvState.personal().isFavorite());
        assertFalse(tvState.personal().isWatched());
        assertEquals(9, tvState.personal().getRating());
        assertEquals(1, tvState.personal().getLogCount());
        assertEquals(12L, tvState.watchlistItemId());
        assertNull(tvState.favoriteItemId());
        assertEquals(31L, tvState.ratingId());

        PersonalBatchEntryDto episodeState = result.items().get(2);
        assertFalse(episodeState.personal().isInWatchlist());
        assertEquals(7, episodeState.personal().getRating());
        assertEquals(1, episodeState.personal().getLogCount());
        assertNull(episodeState.watchlistItemId());
        assertEquals(32L, episodeState.ratingId());

        verifyEachBatchQueryOnce();
    }

    @Test
    void batchSeedsAuthoritativeFalseNullStateAndIdsWhenNoRowsExist() {
        stubEmptyRepositories();
        MediaTargetDto target = target(MediaItemType.TV, 1396L, null, null);

        PersonalBatchEntryDto result = service.batch(USER_ID, List.of(target)).items().getFirst();

        assertEquals(target, result.target());
        assertFalse(result.personal().isInWatchlist());
        assertFalse(result.personal().isFavorite());
        assertNull(result.personal().getRating());
        assertFalse(result.personal().isWatched());
        assertEquals(0, result.personal().getLogCount());
        assertNull(result.watchlistItemId());
        assertNull(result.favoriteItemId());
        assertNull(result.ratingId());
        verifyEachBatchQueryOnce();
    }

    @Test
    void batchAcceptsSeasonZeroForSpecials() {
        stubEmptyRepositories();
        MediaTargetDto special = target(MediaItemType.EPISODE, 1396L, 0, 1);

        PersonalBatchEntryDto result = service.batch(USER_ID, List.of(special)).items().getFirst();

        assertEquals(special, result.target());
        assertEquals(0, result.target().seasonNumber());
        assertEquals(1, result.target().episodeNumber());
        assertFalse(result.personal().isWatched());
        assertNull(result.ratingId());
        verifyEachBatchQueryOnce();
    }

    @Test
    void batchRejectsInvalidCountsAndTargetsBeforeDbCalls() {
        List<MediaTargetDto> tooMany = new ArrayList<>();
        for (int id = 1; id <= 51; id++) {
            tooMany.add(target(MediaItemType.MOVIE, (long) id, null, null));
        }

        assertThrows(BadRequestException.class, () -> service.batch(USER_ID, null));
        assertThrows(BadRequestException.class, () -> service.batch(USER_ID, List.of()));
        assertThrows(BadRequestException.class, () -> service.batch(USER_ID, tooMany));
        assertThrows(BadRequestException.class, () -> service.batch(USER_ID,
                List.of(target(null, 550L, null, null))));
        assertThrows(BadRequestException.class, () -> service.batch(USER_ID,
                List.of(target(MediaItemType.MOVIE, 0L, null, null))));
        assertThrows(BadRequestException.class, () -> service.batch(USER_ID,
                List.of(target(MediaItemType.EPISODE, 1396L, null, 2))));
        assertThrows(BadRequestException.class, () -> service.batch(USER_ID,
                List.of(target(MediaItemType.EPISODE, 1396L, 1, null))));
        BadRequestException negativeSeason = assertThrows(BadRequestException.class, () -> service.batch(USER_ID,
                List.of(target(MediaItemType.EPISODE, 1396L, -1, 2))));
        assertEquals("EPISODE seasonNumber must be at least 0", negativeSeason.getMessage());
        BadRequestException zeroEpisode = assertThrows(BadRequestException.class, () -> service.batch(USER_ID,
                List.of(target(MediaItemType.EPISODE, 1396L, 1, 0))));
        assertEquals("EPISODE episodeNumber must be at least 1", zeroEpisode.getMessage());
        BadRequestException invalidShape = assertThrows(BadRequestException.class, () -> service.batch(USER_ID,
                List.of(target(MediaItemType.MOVIE, 550L, 1, null))));
        assertEquals("seasonNumber and episodeNumber are only valid for EPISODE targets",
                invalidShape.getMessage());
        assertThrows(BadRequestException.class, () -> service.batch(USER_ID,
                List.of(target(MediaItemType.TV, 1396L, null, 2))));
        assertThrows(BadRequestException.class, () -> service.batch(null,
                List.of(target(MediaItemType.MOVIE, 550L, null, null))));

        verifyNoInteractions(watchlistRepository, favoriteRepository, ratingRepository,
                watchedRepository, reviewRepository);
    }

    private void stubEmptyRepositories() {
        when(watchlistRepository.findByUserIdAndTmdbIdInOrderByIdAsc(anyLong(), any())).thenReturn(List.of());
        when(favoriteRepository.findByUserIdAndTmdbIdInOrderByIdAsc(anyLong(), any())).thenReturn(List.of());
        when(ratingRepository.findByUserIdAndTmdbIdInOrderByIdAsc(anyLong(), any())).thenReturn(List.of());
        when(watchedRepository.findByUserIdAndTmdbIdInOrderByIdAsc(anyLong(), any())).thenReturn(List.of());
        when(reviewRepository.findDiaryByUserIdAndTmdbIdIn(anyLong(), any())).thenReturn(List.of());
    }

    private void verifyEachBatchQueryOnce() {
        verify(watchlistRepository, times(1)).findByUserIdAndTmdbIdInOrderByIdAsc(anyLong(), any());
        verify(favoriteRepository, times(1)).findByUserIdAndTmdbIdInOrderByIdAsc(anyLong(), any());
        verify(ratingRepository, times(1)).findByUserIdAndTmdbIdInOrderByIdAsc(anyLong(), any());
        verify(watchedRepository, times(1)).findByUserIdAndTmdbIdInOrderByIdAsc(anyLong(), any());
        verify(reviewRepository, times(1)).findDiaryByUserIdAndTmdbIdIn(anyLong(), any());
    }

    private static MediaTargetDto target(MediaItemType type, Long id, Integer season, Integer episode) {
        return new MediaTargetDto(type, id, season, episode);
    }

    private static WatchlistItem watchlist(Long id, MediaItemType type, Long tmdbId,
                                           Integer season, Integer episode) {
        WatchlistItem item = new WatchlistItem();
        item.setId(id);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        return item;
    }

    private static FavoriteItem favorite(Long id, MediaItemType type, Long tmdbId,
                                         Integer season, Integer episode) {
        FavoriteItem item = new FavoriteItem();
        item.setId(id);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        return item;
    }

    private static Rating rating(Long id, MediaItemType type, Long tmdbId,
                                 Integer season, Integer episode, int score) {
        Rating item = new Rating();
        item.setId(id);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setScore(score);
        return item;
    }

    private static WatchedItem watched(MediaItemType type, Long tmdbId, Integer season, Integer episode) {
        WatchedItem item = new WatchedItem();
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        return item;
    }

    private static Review review(MediaItemType type, Long tmdbId, Integer season,
                                 Integer episode, ReviewEntryType entryType) {
        Review item = new Review();
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setEntryType(entryType);
        return item;
    }
}
