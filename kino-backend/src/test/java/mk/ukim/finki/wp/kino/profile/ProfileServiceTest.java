package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.ProfileSummaryDto;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.ProfilePinnedFavorite;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.ProfilePinnedFavoriteRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProfileServiceTest {
    private static final long USER_ID = 7L;
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-06-15T12:00:00Z"), ZoneOffset.UTC);

    @Mock private WatchlistItemRepository watchlist;
    @Mock private FavoriteItemRepository favorites;
    @Mock private RatingRepository ratings;
    @Mock private ReviewRepository reviews;
    @Mock private WatchedItemRepository watched;
    @Mock private ProfilePinnedFavoriteRepository pins;

    private ProfileService service;

    @BeforeEach
    void setUp() {
        service = new ProfileService(watchlist, favorites, ratings, reviews, watched, pins, CLOCK);
    }

    @Test
    void summaryUsesCanonicalCountsRawScoreConversionAndAllBuckets() {
        when(watchlist.countByUserId(USER_ID)).thenReturn(12L);
        when(favorites.countByUserId(USER_ID)).thenReturn(3L);
        when(ratings.countByUserId(USER_ID)).thenReturn(8L);
        when(reviews.countByUserId(USER_ID)).thenReturn(2L);
        when(watched.countByUserId(USER_ID)).thenReturn(5L);
        when(ratings.averageScoreForUser(USER_ID)).thenReturn(9.0);
        when(ratings.findScoreCountsByUser(USER_ID)).thenReturn(List.of(scoreCount(9, 8)));
        when(watched.findByUserIdAndLastWatchedOnRange(USER_ID,
                LocalDate.of(2026, 1, 1), LocalDate.of(2027, 1, 1)))
                .thenReturn(List.of(marker(MediaItemType.MOVIE, 500, null, null)));

        ProfileSummaryDto summary = service.summary(USER_ID);

        assertEquals(12, summary.getWatchlistCount());
        assertEquals(3, summary.getLikesCount());
        assertEquals(8, summary.getRatingsCount());
        assertEquals(2, summary.getReviewsCount());
        assertEquals(5, summary.getWatchedCount());
        assertEquals(1, summary.getWatchedThisYearCount());
        assertEquals(4.5, summary.getAverageStars());
        assertEquals(10, summary.getRatingDistribution().size());
        assertEquals(8, summary.getRatingDistribution().get(9));
        assertEquals(0, summary.getRatingDistribution().get(1));
        assertEquals(0, summary.getRatingDistribution().get(10));
        assertEquals(4, summary.getPinnedFavorites().size());
        for (int slot = 1; slot <= 4; slot++) {
            assertEquals(slot, summary.getPinnedFavorites().get(slot - 1).getSlotPosition());
            assertNull(summary.getPinnedFavorites().get(slot - 1).getFavoriteItemId());
        }
    }

    @Test
    void averageRoundsHalfUpAfterDividingRawScoreByTwo() {
        when(ratings.averageScoreForUser(USER_ID)).thenReturn(9.5);

        assertEquals(4.8, service.summary(USER_ID).getAverageStars());
    }

    @Test
    void emptyProfileHasNullAverageAndZeroFilledDistribution() {
        when(ratings.averageScoreForUser(USER_ID)).thenReturn(null);

        ProfileSummaryDto summary = service.summary(USER_ID);

        assertNull(summary.getAverageStars());
        assertEquals(10, summary.getRatingDistribution().size());
        assertTrue(summary.getRatingDistribution().values().stream().allMatch(v -> v == 0L));
    }

    @Test
    void thisYearUnionsMarkerOnlyAndUnmarkedHistoryDeduplicatesRewatchesAndKeepsEpisodesSeparate() {
        LocalDate start = LocalDate.of(2026, 1, 1);
        LocalDate end = LocalDate.of(2027, 1, 1);
        when(watched.findByUserIdAndLastWatchedOnRange(USER_ID, start, end)).thenReturn(List.of(
                marker(MediaItemType.MOVIE, 500, null, null), // marker only
                marker(MediaItemType.EPISODE, 1396, 1, 1)));
        when(reviews.findDiaryByUserIdAndWatchedOnRange(USER_ID, start, end)).thenReturn(List.of(
                diary(MediaItemType.MOVIE, 550, null, null, ReviewEntryType.REVIEW),
                diary(MediaItemType.MOVIE, 551, null, null, ReviewEntryType.WATCH), // unmarked history
                diary(MediaItemType.MOVIE, 551, null, null, ReviewEntryType.REVIEW), // rewatch dedupe
                diary(MediaItemType.TV, 1396, null, null, ReviewEntryType.WATCH),
                diary(MediaItemType.EPISODE, 1396, 1, 1, ReviewEntryType.REVIEW),
                diary(MediaItemType.EPISODE, 1396, 1, 2, ReviewEntryType.WATCH)));

        ProfileSummaryDto summary = service.summary(USER_ID);

        // 500, 550, 551, parent TV 1396, S1E1 and S1E2 are six full targets.
        assertEquals(6, summary.getWatchedThisYearCount());
        verify(watched).findByUserIdAndLastWatchedOnRange(USER_ID, start, end);
        verify(reviews).findDiaryByUserIdAndWatchedOnRange(USER_ID, start, end);
    }

    @Test
    void summaryReturnsFourSlotsAndStoredPinMetadata() {
        User user = user(USER_ID);
        FavoriteItem favorite = new FavoriteItem();
        favorite.setId(42L);
        favorite.setUser(user);
        ProfilePinnedFavorite pin = new ProfilePinnedFavorite();
        pin.setUser(user);
        pin.setSlotPosition(2);
        pin.setFavoriteItem(favorite);
        pin.setItemType(MediaItemType.MOVIE);
        pin.setTmdbId(550L);
        pin.setTitle("Fight Club");
        pin.setPosterUrl("/poster.jpg");
        pin.setReleaseDate(LocalDate.of(1999, 10, 15));
        when(pins.findByUserIdOrderBySlotPositionAsc(USER_ID)).thenReturn(List.of(pin));

        ProfileSummaryDto summary = service.summary(USER_ID);

        assertEquals(4, summary.getPinnedFavorites().size());
        assertNull(summary.getPinnedFavorites().get(0).getTitle());
        var pinned = summary.getPinnedFavorites().get(1);
        assertEquals(2, pinned.getSlotPosition());
        assertEquals(42L, pinned.getFavoriteItemId());
        assertEquals(550L, pinned.getDetailId());
        assertEquals("Fight Club", pinned.getTitle());
        assertEquals(1999, pinned.getReleaseYear());
        assertNull(summary.getPinnedFavorites().get(3).getTitle());
    }

    private static RatingRepository.ScoreCountView scoreCount(int score, long count) {
        return new RatingRepository.ScoreCountView() {
            @Override public Integer getScore() { return score; }
            @Override public Long getCount() { return count; }
        };
    }

    private static WatchedItem marker(MediaItemType type, long tmdbId, Integer season, Integer episode) {
        WatchedItem item = new WatchedItem();
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        return item;
    }

    private static Review diary(MediaItemType type, long tmdbId, Integer season, Integer episode,
                                ReviewEntryType entryType) {
        Review review = new Review();
        review.setItemType(type);
        review.setTmdbId(tmdbId);
        review.setSeasonNumber(season);
        review.setEpisodeNumber(episode);
        review.setEntryType(entryType);
        return review;
    }

    private static User user(long id) {
        User user = new User("a@b.c", "hash", "A");
        user.setId(id);
        return user;
    }
}
