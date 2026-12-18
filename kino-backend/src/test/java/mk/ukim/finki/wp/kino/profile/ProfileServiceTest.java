package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.dto.api.ProfileSummaryDto;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProfileServiceTest {

    @Mock private WatchlistItemRepository watchlist;
    @Mock private FavoriteItemRepository favorites;
    @Mock private RatingRepository ratings;
    @Mock private ReviewRepository reviews;

    private ProfileService service;

    @BeforeEach
    void setUp() {
        service = new ProfileService(watchlist, favorites, ratings, reviews);
    }

    @Test
    void summaryCountsEachFeatureForTheCaller() {
        when(watchlist.countByUserId(7L)).thenReturn(12L);
        when(favorites.countByUserId(7L)).thenReturn(3L);
        when(ratings.countByUserId(7L)).thenReturn(8L);
        when(reviews.countByUserId(7L)).thenReturn(2L);
        when(ratings.averageScoreForUser(7L)).thenReturn(7.5);

        ProfileSummaryDto summary = service.summary(7L);

        assertEquals(12, summary.getWatchlistCount());
        assertEquals(3, summary.getFavoriteCount());
        assertEquals(8, summary.getRatingCount());
        assertEquals(2, summary.getReviewCount());
        assertEquals(7.5, summary.getAverageScore());
    }

    @Test
    void anEmptyProfileHasNoAverage() {
        when(ratings.averageScoreForUser(7L)).thenReturn(null);

        assertNull(service.summary(7L).getAverageScore());
    }
}
