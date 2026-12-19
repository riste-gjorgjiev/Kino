package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReviewMetadataServiceTest {
    @Mock private WatchedItemRepository watched;
    @Mock private RatingRepository ratings;
    @Mock private FavoriteItemRepository favorites;
    @Mock private WatchlistItemRepository watchlist;
    @Mock private MediaSnapshotService snapshotService;

    private ReviewMetadataService service;

    @BeforeEach
    void setUp() {
        service = new ReviewMetadataService(watched, ratings, favorites, watchlist, snapshotService);
    }

    @Test
    void completeStoredSnapshotWinsWithoutLocalOrRemoteCalls() {
        Review review = review(1L, user(7L), MediaItemType.MOVIE, 550, null, null);
        review.setTitle("Stored");
        review.setPosterUrl("/stored.jpg");
        review.setReleaseDate(LocalDate.of(1999, 10, 15));

        Map<Review, MediaSnapshotDto> result = service.snapshots(List.of(review));

        assertEquals("Stored", result.get(review).getTitle());
        assertEquals("/stored.jpg", result.get(review).getPosterUrl());
        verifyNoInteractions(watched, ratings, favorites, watchlist, snapshotService);
    }

    @Test
    void legacyFallbackIsLocalFirstPrioritizedAndExactTarget() {
        User owner = user(7L);
        Review review = review(1L, owner, MediaItemType.MOVIE, 550, null, null);
        WatchedItem exactWatched = watched(owner, MediaItemType.MOVIE, 550, null, null, "Watched title");
        WatchedItem wrongEpisode = watched(owner, MediaItemType.EPISODE, 550, 1, 1, "Wrong episode");
        WatchedItem wrongUser = watched(user(8L), MediaItemType.MOVIE, 550, null, null, "Wrong user");
        Rating exactRating = rating(owner, MediaItemType.MOVIE, 550, null, null, "Rating title");
        exactRating.setPosterUrl("/rating.jpg");
        exactRating.setReleaseDate(LocalDate.of(2020, 1, 2));
        exactRating.setVoteAverage(8.4);
        FavoriteItem exactFavorite = favorite(owner, MediaItemType.MOVIE, 550, null, null, "Favorite title");
        exactFavorite.setPosterUrl("/favorite.jpg");
        WatchlistItem exactWatchlist = watchlist(owner, MediaItemType.MOVIE, 550, null, null, "Watchlist title");
        exactWatchlist.setSubtitle("watchlist subtitle");
        exactWatchlist.setPosterUrl("/watchlist.jpg");
        when(watched.findByUserIdInAndTmdbIdInOrderByIdDesc(anyCollection(), anyCollection()))
                .thenReturn(List.of(wrongEpisode, wrongUser, exactWatched));
        when(ratings.findByUserIdInAndTmdbIdInOrderByIdDesc(anyCollection(), anyCollection()))
                .thenReturn(List.of(exactRating));
        when(favorites.findByUserIdInAndTmdbIdInOrderByIdDesc(anyCollection(), anyCollection()))
                .thenReturn(List.of(exactFavorite));
        when(watchlist.findByUserIdInAndTmdbIdInOrderByIdDesc(anyCollection(), anyCollection()))
                .thenReturn(List.of(exactWatchlist));

        MediaSnapshotDto result = service.snapshots(List.of(review)).get(review);

        assertEquals("Watched title", result.getTitle());
        assertEquals("/rating.jpg", result.getPosterUrl());
        assertEquals("2020-01-02", result.getReleaseDate());
        assertEquals("watchlist subtitle", result.getSubtitle());
        assertEquals(8.4, result.getRating());
        verify(snapshotService, never()).resolve(any(), anyLong(), any(), any());
    }

    @Test
    void remoteFailureOnlyLeavesThatLegacyCardUnknown() {
        Review stale = review(1L, user(7L), MediaItemType.MOVIE, 550, null, null);
        Review valid = review(2L, user(7L), MediaItemType.MOVIE, 551, null, null);
        when(snapshotService.resolve(MediaItemType.MOVIE, 550L, null, null))
                .thenThrow(new RuntimeException("stale"));
        when(snapshotService.resolve(MediaItemType.MOVIE, 551L, null, null))
                .thenReturn(new MediaSnapshotDto("Recovered", null, null, null, null));

        Map<Review, MediaSnapshotDto> result = service.snapshots(List.of(stale, valid));

        assertEquals(2, result.size());
        assertNull(result.get(stale).getTitle());
        assertEquals("Recovered", result.get(valid).getTitle());
    }

    @Test
    void remoteReconciliationIsStrictlyBounded() {
        User owner = user(7L);
        List<Review> rows = new ArrayList<>();
        for (int i = 0; i < 25; i++) {
            rows.add(review((long) i, owner, MediaItemType.MOVIE, 1000 + i, null, null));
        }
        when(snapshotService.resolve(any(), anyLong(), any(), any())).thenAnswer(inv ->
                new MediaSnapshotDto("Remote " + inv.getArgument(1), null, null, null, null));

        Map<Review, MediaSnapshotDto> result = service.snapshots(rows);

        verify(snapshotService, times(ReviewMetadataService.MAX_REMOTE_RECONCILIATION))
                .resolve(any(), anyLong(), any(), any());
        assertEquals(ReviewMetadataService.MAX_REMOTE_RECONCILIATION,
                result.values().stream().filter(s -> s.getTitle() != null).count());
    }

    @Test
    void likedBatchUsesCurrentCallerAndExactFullTarget() {
        User owner = user(7L);
        Review movie = review(1L, owner, MediaItemType.MOVIE, 550, null, null);
        Review tv = review(2L, owner, MediaItemType.TV, 1396, null, null);
        Review episode2 = review(3L, owner, MediaItemType.EPISODE, 1396, 1, 2);
        Review episode3 = review(4L, owner, MediaItemType.EPISODE, 1396, 1, 3);
        List<Review> rows = List.of(movie, tv, episode2, episode3);
        when(favorites.findByUserIdAndTmdbIdInOrderByIdAsc(eq(7L), anyCollection())).thenReturn(List.of(
                favorite(owner, MediaItemType.MOVIE, 550, null, null, "movie"),
                favorite(owner, MediaItemType.TV, 1396, null, null, "tv"),
                favorite(owner, MediaItemType.EPISODE, 1396, 1, 2, "episode")));

        Set<MediaTarget> result = service.likedTargets(7L, rows);

        assertEquals(3, result.size());
        assertTrue(result.contains(new MediaTarget(MediaItemType.MOVIE, 550, null, null)));
        assertTrue(result.contains(new MediaTarget(MediaItemType.TV, 1396, null, null)));
        assertTrue(result.contains(new MediaTarget(MediaItemType.EPISODE, 1396, 1, 2)));
        assertFalse(result.contains(new MediaTarget(MediaItemType.EPISODE, 1396, 1, 3)));
        verify(favorites, times(1)).findByUserIdAndTmdbIdInOrderByIdAsc(eq(7L), anyCollection());
    }

    private static Review review(long id, User user, MediaItemType type, long tmdbId,
                                 Integer season, Integer episode) {
        Review review = new Review();
        review.setId(id);
        review.setUser(user);
        review.setItemType(type);
        review.setTmdbId(tmdbId);
        review.setSeasonNumber(season);
        review.setEpisodeNumber(episode);
        return review;
    }

    private static WatchedItem watched(User user, MediaItemType type, long tmdbId,
                                       Integer season, Integer episode, String title) {
        WatchedItem item = new WatchedItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle(title);
        return item;
    }

    private static Rating rating(User user, MediaItemType type, long tmdbId,
                                 Integer season, Integer episode, String title) {
        Rating item = new Rating();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle(title);
        return item;
    }

    private static FavoriteItem favorite(User user, MediaItemType type, long tmdbId,
                                         Integer season, Integer episode, String title) {
        FavoriteItem item = new FavoriteItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle(title);
        return item;
    }

    private static WatchlistItem watchlist(User user, MediaItemType type, long tmdbId,
                                           Integer season, Integer episode, String title) {
        WatchlistItem item = new WatchlistItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle(title);
        return item;
    }

    private static User user(long id) {
        User user = new User("user" + id + "@example.com", "hash", "User " + id);
        user.setId(id);
        return user;
    }
}
