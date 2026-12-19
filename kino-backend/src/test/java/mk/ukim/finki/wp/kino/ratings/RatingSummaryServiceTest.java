package mk.ukim.finki.wp.kino.ratings;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.ratings.dto.RatingSummaryDto;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RatingSummaryServiceTest {
    @Mock private RatingRepository ratingRepository;
    @Mock private ReviewRepository reviewRepository;
    @Mock private FavoriteItemRepository favoriteRepository;

    private RatingSummaryService service;

    @BeforeEach
    void setUp() {
        service = new RatingSummaryService(ratingRepository, reviewRepository, favoriteRepository);
    }

    @Test
    void emptySummaryHasNullAverageAndAllTenZeroBuckets() {
        when(ratingRepository.findScoreCountsByTarget(MediaItemType.MOVIE, 550L)).thenReturn(List.of());

        RatingSummaryDto result = service.summary(MediaItemType.MOVIE, 550L);

        assertNull(result.averageStars());
        assertEquals(0, result.totalRatings());
        assertEquals(0, result.totalWatches());
        assertEquals(0, result.totalLikes());
        assertEquals(IntStream.rangeClosed(1, 10).boxed().toList(), List.copyOf(result.distribution().keySet()));
        assertTrue(result.distribution().values().stream().allMatch(count -> count == 0));
        verify(reviewRepository).countDiaryByTarget(MediaItemType.MOVIE, 550L);
        verify(favoriteRepository).countByTarget(MediaItemType.MOVIE, 550L);
    }

    @Test
    void averageUsesCurrentIntegerRatingsThenDividesByTwo() {
        when(ratingRepository.findScoreCountsByTarget(MediaItemType.MOVIE, 550L))
                .thenReturn(List.of(row(8, 2), row(10, 1)));
        when(reviewRepository.countDiaryByTarget(MediaItemType.MOVIE, 550L)).thenReturn(4L);
        when(favoriteRepository.countByTarget(MediaItemType.MOVIE, 550L)).thenReturn(3L);

        RatingSummaryDto result = service.summary(MediaItemType.MOVIE, 550L);

        assertEquals(4.3, result.averageStars());
        assertEquals(3, result.totalRatings());
        assertEquals(4, result.totalWatches());
        assertEquals(3, result.totalLikes());
        assertEquals(2, result.distribution().get(8));
        assertEquals(1, result.distribution().get(10));
        assertEquals(0, result.distribution().get(1));
    }

    @Test
    void averageRoundsHalfUpOnlyAfterConversionToStars() {
        // 13 / 10 = 1.3 on the integer scale; 1.3 / 2 = 0.65, which must become 0.7.
        when(ratingRepository.findScoreCountsByTarget(MediaItemType.TV, 1396L))
                .thenReturn(List.of(row(1, 7), row(2, 3)));

        RatingSummaryDto result = service.summary(MediaItemType.TV, 1396L);

        assertEquals(0.7, result.averageStars());
        assertEquals(10, result.totalRatings());
        assertEquals(7, result.distribution().get(1));
        assertEquals(3, result.distribution().get(2));
    }

    @Test
    void rejectsEpisodesUnknownTypesAndNonPositiveIdsBeforeQuerying() {
        assertThrows(BadRequestException.class, () -> service.summary(MediaItemType.EPISODE, 1396L));
        assertThrows(BadRequestException.class, () -> service.summary(null, 1396L));
        assertThrows(BadRequestException.class, () -> service.summary(MediaItemType.MOVIE, 0));
        assertThrows(BadRequestException.class, () -> service.summary(MediaItemType.TV, -1));
        verifyNoInteractions(ratingRepository, reviewRepository, favoriteRepository);
    }

    private static RatingRepository.ScoreCountView row(int score, long count) {
        return new RatingRepository.ScoreCountView() {
            @Override public Integer getScore() { return score; }
            @Override public Long getCount() { return count; }
        };
    }
}
