package mk.ukim.finki.wp.kino.home;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.home.dto.HomeActivityDto;
import mk.ukim.finki.wp.kino.home.dto.HomeActivityType;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class HomeActivityServiceTest {

    private static final long USER_ID = 7L;

    @Mock
    private RatingRepository ratingRepository;
    @Mock
    private ReviewRepository reviewRepository;
    @Mock
    private MediaSnapshotService snapshotService;

    private HomeActivityService service;

    @BeforeEach
    void setUp() {
        service = new HomeActivityService(ratingRepository, reviewRepository, snapshotService);
    }

    @Test
    void mergesChronologicallyDeduplicatesAndUsesTheLatestAction() {
        Rating olderMovieRating = rating(1L, 100L, 7, "2026-01-01T00:00:00Z");
        Rating newerMovieRating = rating(2L, 200L, 8, "2026-01-05T00:00:00Z");
        Review latestReview = review(1L, 100L, 9, "2026-01-06T00:00:00Z");
        Review tvReview = review(2L, 300L, null, "2026-01-04T00:00:00Z");
        tvReview.setItemType(MediaItemType.TV);
        Review olderRatingTargetReview = review(3L, 200L, 6, "2026-01-03T00:00:00Z");
        Review repeatedReview = review(4L, 100L, 10, "2026-01-02T00:00:00Z");
        repeatedReview.setWatchedOn(LocalDate.of(2035, 1, 1));
        stubHistory(
                List.of(newerMovieRating, olderMovieRating),
                List.of(latestReview, tvReview, olderRatingTargetReview, repeatedReview));
        stubCurrentRating(olderMovieRating);
        when(ratingRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.TV, 300L, null, null)).thenReturn(Optional.empty());
        when(reviewRepository
                .findFirstByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumberAndScoreIsNotNullAndEntryTypeOrderByCreatedAtDescIdDesc(
                        USER_ID, MediaItemType.TV, 300L, null, null, ReviewEntryType.REVIEW)).thenReturn(Optional.empty());
        when(snapshotService.resolve(MediaItemType.TV, 300L, null, null))
                .thenReturn(new MediaSnapshotDto("TV snapshot", null, "/tv.jpg", "2024-02-03", 8.0));

        List<HomeActivityDto> result = service.list(USER_ID);

        assertEquals(List.of(100L, 200L, 300L), result.stream().map(HomeActivityDto::tmdbId).toList());
        assertEquals(List.of(HomeActivityType.REVIEW, HomeActivityType.RATING, HomeActivityType.REVIEW),
                result.stream().map(HomeActivityDto::activityType).toList());
        assertEquals(List.of(
                        Instant.parse("2026-01-06T00:00:00Z"),
                        Instant.parse("2026-01-05T00:00:00Z"),
                        Instant.parse("2026-01-04T00:00:00Z")),
                result.stream().map(HomeActivityDto::activityAt).toList());
        assertEquals(java.util.Arrays.asList(9, 8, null), result.stream().map(HomeActivityDto::score).toList());
        assertEquals("Rating 100", result.get(0).title());
        assertEquals("Rating 200", result.get(1).title());
        assertEquals("TV snapshot", result.get(2).title());
        assertEquals(MediaType.TV, result.get(2).mediaType());
        verify(snapshotService, times(1)).resolve(any(), anyLong(), any(), any());
        verify(snapshotService, never()).resolve(MediaItemType.MOVIE, 100L, null, null);
        verify(snapshotService, never()).resolve(MediaItemType.MOVIE, 200L, null, null);
        verify(reviewRepository, never())
                .findFirstByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumberAndScoreIsNotNullAndEntryTypeOrderByCreatedAtDescIdDesc(
                        USER_ID, MediaItemType.MOVIE, 100L, null, null, ReviewEntryType.REVIEW);

        ArgumentCaptor<Pageable> ratingPage = ArgumentCaptor.forClass(Pageable.class);
        verify(ratingRepository).findByUserId(eq(USER_ID), ratingPage.capture());
        assertEquals(Sort.Direction.DESC, ratingPage.getValue().getSort().getOrderFor("updatedAt").getDirection());
        assertEquals(Sort.Direction.DESC, ratingPage.getValue().getSort().getOrderFor("id").getDirection());
        ArgumentCaptor<Pageable> reviewPage = ArgumentCaptor.forClass(Pageable.class);
        verify(reviewRepository).findByUserId(eq(USER_ID), reviewPage.capture());
        assertEquals(Sort.Direction.DESC, reviewPage.getValue().getSort().getOrderFor("createdAt").getDirection());
        assertEquals(Sort.Direction.DESC, reviewPage.getValue().getSort().getOrderFor("id").getDirection());
        assertNull(reviewPage.getValue().getSort().getOrderFor("watchedOn"));
    }

    @Test
    void nullScoreWinningReviewUsesScoredReviewNewerThanCurrentRating() {
        Rating currentRating = rating(1L, 100L, 7, "2026-01-08T00:00:00Z");
        Review winningReview = review(10L, 100L, null, "2026-01-10T00:00:00Z");
        Review latestScoredReview = review(9L, 100L, 9, "2026-01-09T00:00:00Z");
        Review olderScoredReview = review(8L, 100L, 5, "2026-01-07T00:00:00Z");
        stubHistory(List.of(currentRating), List.of(winningReview, latestScoredReview, olderScoredReview));
        stubCurrentRating(currentRating);
        stubScoredReview(latestScoredReview);

        List<HomeActivityDto> result = service.list(USER_ID);

        assertEquals(1, result.size());
        assertEquals(HomeActivityType.REVIEW, result.getFirst().activityType());
        assertEquals(Instant.parse("2026-01-10T00:00:00Z"), result.getFirst().activityAt());
        assertEquals(9, result.getFirst().score());
        assertEquals("Rating 100", result.getFirst().title());
        verifyNoInteractions(snapshotService);
    }

    @Test
    void nullScoreWinningReviewUsesRatingNewerThanScoredReview() {
        Rating currentRating = rating(1L, 100L, 8, "2026-01-09T00:00:00Z");
        Review winningReview = review(10L, 100L, null, "2026-01-10T00:00:00Z");
        Review olderScoredReview = review(9L, 100L, 6, "2026-01-08T00:00:00Z");
        stubHistory(List.of(currentRating), List.of(winningReview, olderScoredReview));
        stubCurrentRating(currentRating);
        stubScoredReview(olderScoredReview);

        List<HomeActivityDto> result = service.list(USER_ID);

        assertEquals(1, result.size());
        assertEquals(8, result.getFirst().score());
        assertEquals(HomeActivityType.REVIEW, result.getFirst().activityType());
        verifyNoInteractions(snapshotService);
    }

    @Test
    void repeatedReviewsArePagedUntilSixUniqueTargetsAreFound() {
        List<Review> reviews = new ArrayList<>();
        for (int i = 0; i < 7; i++) {
            reviews.add(review(i + 1L, 100L, 10, dateInJanuary(20 - i)));
        }
        for (int i = 0; i < 6; i++) {
            reviews.add(review(10L + i, 101L + i, 8, dateInJanuary(13 - i)));
        }
        stubHistory(List.of(), reviews);
        when(snapshotService.resolve(eq(MediaItemType.MOVIE), anyLong(), isNull(), isNull()))
                .thenAnswer(invocation -> new MediaSnapshotDto(
                        "Title " + invocation.getArgument(1), null, null, null, null));

        List<HomeActivityDto> result = service.list(USER_ID);

        assertEquals(List.of(100L, 101L, 102L, 103L, 104L, 105L),
                result.stream().map(HomeActivityDto::tmdbId).toList());
        assertEquals(6, result.size());
        assertEquals(Instant.parse("2026-01-20T00:00:00Z"), result.getFirst().activityAt());
        assertEquals(10, result.getFirst().score());

        ArgumentCaptor<Pageable> pages = ArgumentCaptor.forClass(Pageable.class);
        verify(reviewRepository, times(2)).findByUserId(eq(USER_ID), pages.capture());
        assertEquals(List.of(0, 1), pages.getAllValues().stream().map(Pageable::getPageNumber).toList());
        assertTrue(pages.getAllValues().stream().allMatch(page -> page.getPageSize() == HomeActivityService.PAGE_SIZE));
        verify(snapshotService, times(6)).resolve(any(), anyLong(), any(), any());
        verify(snapshotService, never()).resolve(MediaItemType.MOVIE, 106L, null, null);
    }

    @Test
    void episodeUsesParentDetailIdAndRatingSnapshot() {
        Rating episode = rating(1L, 2000L, 9, "2026-01-01T00:00:00Z");
        episode.setItemType(MediaItemType.EPISODE);
        episode.setParentTmdbId(1396L);
        episode.setSeasonNumber(1);
        episode.setEpisodeNumber(2);
        episode.setTitle("Breaking Bad — Pilot");
        episode.setSubtitle("S1E2");
        episode.setPosterUrl("/episode.jpg");
        episode.setReleaseDate(LocalDate.of(2024, 1, 2));
        stubHistory(List.of(episode), List.of());

        List<HomeActivityDto> result = service.list(USER_ID);

        assertEquals(1, result.size());
        HomeActivityDto dto = result.getFirst();
        assertEquals(MediaItemType.EPISODE, dto.itemType());
        assertEquals(MediaType.TV, dto.mediaType());
        assertEquals(2000L, dto.tmdbId());
        assertEquals(1396L, dto.detailId());
        assertEquals("Breaking Bad — Pilot", dto.title());
        assertEquals("S1E2", dto.subtitle());
        assertEquals("/episode.jpg", dto.posterUrl());
        assertEquals("2024-01-02", dto.releaseDate());
        assertEquals(1, dto.seasonNumber());
        assertEquals(2, dto.episodeNumber());
        verifyNoInteractions(snapshotService);
    }

    @Test
    void metadataFailureIsIsolatedToOneFinalTarget() {
        Review first = review(1L, 100L, 8, "2026-01-02T00:00:00Z");
        Review second = review(2L, 200L, 7, "2026-01-01T00:00:00Z");
        stubHistory(List.of(), List.of(first, second));
        when(snapshotService.resolve(MediaItemType.MOVIE, 100L, null, null))
                .thenThrow(new IllegalStateException("stale target"));
        when(snapshotService.resolve(MediaItemType.MOVIE, 200L, null, null))
                .thenReturn(new MediaSnapshotDto("Available", null, null, null, null));

        List<HomeActivityDto> result = service.list(USER_ID);

        assertEquals(2, result.size());
        assertEquals("Unknown title", result.get(0).title());
        assertEquals("Available", result.get(1).title());
    }

    @Test
    void emptyHistoryReturnsAnEmptyArrayWithoutMetadataLookups() {
        stubHistory(List.of(), List.of());

        List<HomeActivityDto> result = service.list(USER_ID);

        assertTrue(result.isEmpty());
        verifyNoInteractions(snapshotService);
        verify(ratingRepository, never()).findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                anyLong(), any(), anyLong(), any(), any());
        verify(reviewRepository, never())
                .findFirstByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumberAndScoreIsNotNullAndEntryTypeOrderByCreatedAtDescIdDesc(
                        anyLong(), any(), anyLong(), any(), any(), any());
    }

    private void stubHistory(List<Rating> ratings, List<Review> reviews) {
        when(ratingRepository.findByUserId(eq(USER_ID), any(Pageable.class)))
                .thenAnswer(invocation -> page(invocation.getArgument(1), ratings));
        when(reviewRepository.findByUserId(eq(USER_ID), any(Pageable.class)))
                .thenAnswer(invocation -> page(invocation.getArgument(1), reviews));
    }

    private void stubCurrentRating(Rating rating) {
        when(ratingRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, rating.getItemType(), rating.getTmdbId(),
                rating.getSeasonNumber(), rating.getEpisodeNumber())).thenReturn(Optional.of(rating));
    }

    private void stubScoredReview(Review review) {
        when(reviewRepository
                .findFirstByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumberAndScoreIsNotNullAndEntryTypeOrderByCreatedAtDescIdDesc(
                        USER_ID, review.getItemType(), review.getTmdbId(),
                        review.getSeasonNumber(), review.getEpisodeNumber(), ReviewEntryType.REVIEW))
                .thenReturn(Optional.of(review));
    }

    private static <T> Page<T> page(Pageable pageable, List<T> values) {
        int from = (int) Math.min(pageable.getOffset(), values.size());
        int to = Math.min(from + pageable.getPageSize(), values.size());
        return new PageImpl<>(values.subList(from, to), pageable, values.size());
    }

    private static Rating rating(long id, long tmdbId, int score, String updatedAt) {
        Rating rating = new Rating();
        rating.setId(id);
        rating.setItemType(MediaItemType.MOVIE);
        rating.setTmdbId(tmdbId);
        rating.setScore(score);
        rating.setTitle("Rating " + tmdbId);
        rating.setSubtitle("Rating subtitle");
        rating.setPosterUrl("/rating-" + tmdbId + ".jpg");
        rating.setReleaseDate(LocalDate.of(2020, 1, 1));
        rating.setUpdatedAt(Instant.parse(updatedAt));
        return rating;
    }

    private static Review review(long id, long tmdbId, Integer score, String createdAt) {
        Review review = new Review();
        review.setId(id);
        review.setItemType(MediaItemType.MOVIE);
        review.setTmdbId(tmdbId);
        review.setScore(score);
        review.setBody("Review " + id);
        review.setWatchedOn(LocalDate.of(2000, 1, 1));
        review.setCreatedAt(Instant.parse(createdAt));
        return review;
    }

    private static String dateInJanuary(int day) {
        return "2026-01-" + String.format("%02d", day) + "T00:00:00Z";
    }
}
