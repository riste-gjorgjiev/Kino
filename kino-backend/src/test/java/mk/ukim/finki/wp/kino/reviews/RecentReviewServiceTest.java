package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.reviews.dto.RecentReviewDto;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.User;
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
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RecentReviewServiceTest {
    @Mock private ReviewRepository repository;
    @Mock private MediaSnapshotService snapshotService;
    private RecentReviewService service;

    @BeforeEach
    void setUp() {
        service = new RecentReviewService(repository, snapshotService);
    }

    @Test
    void emptyHistoryReturnsAnEmptyArrayWithoutMetadataCalls() {
        stubSinglePage(List.of());
        assertTrue(service.recent().isEmpty());
        verifyNoInteractions(snapshotService);
    }

    @Test
    void deduplicatesFullTargetsBeforeResolvingOnlyFinalSix() {
        Instant base = Instant.parse("2026-12-19T00:00:00Z");
        List<Review> reviews = new java.util.ArrayList<>();
        // Newest duplicate is retained; older rows do not consume a slot or metadata call.
        reviews.add(review(20, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(20)));
        reviews.add(review(19, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(19)));
        for (int i = 2; i <= 8; i++) {
            reviews.add(review(20 + i, MediaItemType.MOVIE, i, null, null, base.plusSeconds(20 - i)));
        }
        stubSinglePage(reviews);
        when(snapshotService.resolve(any(), anyLong(), any(), any())).thenAnswer(inv ->
                new MediaSnapshotDto("Title " + inv.getArgument(1), null,
                        "/poster-" + inv.getArgument(1) + ".jpg", "2020-01-01", null));

        List<RecentReviewDto> result = service.recent();
        assertEquals(6, result.size());
        assertEquals(List.of(20L, 22L, 23L, 24L, 25L, 26L),
                result.stream().map(RecentReviewDto::id).toList());
        verify(snapshotService, times(6)).resolve(any(), anyLong(), any(), any());
        verify(snapshotService, times(1)).resolve(MediaItemType.MOVIE, 1L, null, null);
    }

    @Test
    void repeatedTargetsAcrossPageBoundariesDoNotFetchLaterPagesAfterSix() {
        Instant base = Instant.parse("2026-12-19T00:00:00Z");
        Page<Review> first = new PageImpl<>(List.of(
                review(60, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(60)),
                review(59, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(59)),
                review(58, MediaItemType.MOVIE, 2, null, null, base.plusSeconds(58)),
                review(57, MediaItemType.MOVIE, 2, null, null, base.plusSeconds(57)),
                review(56, MediaItemType.MOVIE, 3, null, null, base.plusSeconds(56)),
                review(55, MediaItemType.MOVIE, 3, null, null, base.plusSeconds(55))),
                PageRequest.of(0, RecentReviewService.PAGE_SIZE), 18);
        // The first row is another old copy of target 1.  Targets 4, 5 and 6
        // complete the feed on this page; targets 7/8 and page 3 are unnecessary.
        Page<Review> second = new PageImpl<>(List.of(
                review(54, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(54)),
                review(53, MediaItemType.MOVIE, 4, null, null, base.plusSeconds(53)),
                review(52, MediaItemType.MOVIE, 5, null, null, base.plusSeconds(52)),
                review(51, MediaItemType.MOVIE, 6, null, null, base.plusSeconds(51)),
                review(50, MediaItemType.MOVIE, 7, null, null, base.plusSeconds(50)),
                review(49, MediaItemType.MOVIE, 8, null, null, base.plusSeconds(49))),
                PageRequest.of(1, RecentReviewService.PAGE_SIZE), 18);
        when(repository.findAllByOrderByCreatedAtDescIdDesc(any(Pageable.class)))
                .thenReturn(first, second);
        when(snapshotService.resolve(any(), anyLong(), any(), any())).thenReturn(
                new MediaSnapshotDto("Title", null, null, null, null));

        List<RecentReviewDto> result = service.recent();
        assertEquals(List.of(60L, 58L, 56L, 53L, 52L, 51L),
                result.stream().map(RecentReviewDto::id).toList());
        verify(repository, times(2)).findAllByOrderByCreatedAtDescIdDesc(any(Pageable.class));
        verify(snapshotService, times(6)).resolve(any(), anyLong(), any(), any());

        ArgumentCaptor<Pageable> pages = ArgumentCaptor.forClass(Pageable.class);
        verify(repository, times(2)).findAllByOrderByCreatedAtDescIdDesc(pages.capture());
        assertEquals(List.of(0, 1), pages.getAllValues().stream().map(Pageable::getPageNumber).toList());
        assertEquals(RecentReviewService.PAGE_SIZE, pages.getValue().getPageSize());
        assertEquals(Sort.Order.desc("createdAt"), pages.getValue().getSort().getOrderFor("createdAt"));
        assertEquals(Sort.Order.desc("id"), pages.getValue().getSort().getOrderFor("id"));
    }

    @Test
    void exhaustsSortedPagesWhenFewerThanSixUniqueTargetsExist() {
        Instant base = Instant.parse("2026-12-19T00:00:00Z");
        Page<Review> first = new PageImpl<>(List.of(
                review(60, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(60)),
                review(59, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(59)),
                review(58, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(58)),
                review(57, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(57)),
                review(56, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(56)),
                review(55, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(55))),
                PageRequest.of(0, RecentReviewService.PAGE_SIZE), 8);
        Page<Review> second = new PageImpl<>(List.of(
                review(54, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(54)),
                review(53, MediaItemType.MOVIE, 1, null, null, base.plusSeconds(53))),
                PageRequest.of(1, RecentReviewService.PAGE_SIZE), 8);
        when(repository.findAllByOrderByCreatedAtDescIdDesc(any(Pageable.class)))
                .thenReturn(first, second);
        when(snapshotService.resolve(any(), anyLong(), any(), any())).thenReturn(
                new MediaSnapshotDto("Title", null, null, null, null));

        List<RecentReviewDto> result = service.recent();
        assertEquals(1, result.size());
        assertEquals(60L, result.getFirst().id());
        verify(repository, times(2)).findAllByOrderByCreatedAtDescIdDesc(any(Pageable.class));
        verify(snapshotService, times(1)).resolve(any(), anyLong(), any(), any());
    }

    @Test
    void sameTmdbIdWithDifferentTypeOrEpisodeIsADifferentTarget() {
        Instant now = Instant.parse("2026-12-19T00:00:00Z");
        stubSinglePage(List.of(
                review(1, MediaItemType.MOVIE, 50, null, null, now),
                review(2, MediaItemType.TV, 50, null, null, now.minusSeconds(1)),
                review(3, MediaItemType.EPISODE, 50, 1, 1, now.minusSeconds(2)),
                review(4, MediaItemType.EPISODE, 50, 1, 2, now.minusSeconds(3))));
        when(snapshotService.resolve(any(), anyLong(), any(), any())).thenReturn(
                new MediaSnapshotDto("Title", null, null, null, null));

        assertEquals(4, service.recent().size());
        verify(snapshotService, times(4)).resolve(any(), anyLong(), any(), any());
    }

    @Test
    void episodeUsesParentDetailIdAndSnapshotMetadata() {
        Review episode = review(9, MediaItemType.EPISODE, 1396L, 2, 3,
                Instant.parse("2026-12-19T00:00:00Z"));
        episode.setParentTmdbId(999L);
        episode.setScore(null);
        stubSinglePage(List.of(episode));
        when(snapshotService.resolve(MediaItemType.EPISODE, 1396L, 2, 3)).thenReturn(
                new MediaSnapshotDto("Show — Episode", "S2E3", "/still.jpg", "2024-01-02", 8.0));

        RecentReviewDto result = service.recent().getFirst();
        assertEquals(MediaType.TV, result.mediaType());
        assertEquals(1396L, result.tmdbId());
        assertEquals(999L, result.detailId());
        assertEquals("Show — Episode", result.title());
        assertEquals("S2E3", result.subtitle());
        assertEquals("/still.jpg", result.posterUrl());
        assertEquals("2024-01-02", result.releaseDate());
        assertNull(result.score());
        assertEquals(2, result.seasonNumber());
        assertEquals(3, result.episodeNumber());
    }

    @Test
    void staleMetadataFallsBackWithoutHidingOtherReviews() {
        Review stale = review(1, MediaItemType.MOVIE, 1, null, null,
                Instant.parse("2026-12-19T00:00:02Z"));
        Review valid = review(2, MediaItemType.MOVIE, 2, null, null,
                Instant.parse("2026-12-19T00:00:01Z"));
        stubSinglePage(List.of(stale, valid));
        when(snapshotService.resolve(MediaItemType.MOVIE, 1L, null, null))
                .thenThrow(new RuntimeException("stale"));
        when(snapshotService.resolve(MediaItemType.MOVIE, 2L, null, null)).thenReturn(
                new MediaSnapshotDto("Valid", null, null, null, null));

        List<RecentReviewDto> result = service.recent();
        assertEquals("Unknown title", result.get(0).title());
        assertNull(result.get(0).posterUrl());
        assertEquals("Valid", result.get(1).title());
    }

    @Test
    void requestsSortedPagesAndDoesNotExposePrivateFields() {
        Instant same = Instant.parse("2026-12-19T00:00:00Z");
        Review lower = review(1, MediaItemType.MOVIE, 1, null, null, same);
        Review higher = review(2, MediaItemType.MOVIE, 2, null, null, same);
        stubSinglePage(List.of(higher, lower));
        when(snapshotService.resolve(any(), anyLong(), any(), any())).thenReturn(
                new MediaSnapshotDto("Title", null, null, null, null));

        List<RecentReviewDto> result = service.recent();
        assertEquals(List.of(2L, 1L), result.stream().map(RecentReviewDto::id).toList());
        assertEquals(List.of("id", "itemType", "mediaType", "tmdbId", "detailId", "title",
                        "subtitle", "posterUrl", "releaseDate", "authorDisplayName", "score",
                        "createdAt", "seasonNumber", "episodeNumber"),
                java.util.Arrays.stream(RecentReviewDto.class.getRecordComponents())
                        .map(java.lang.reflect.RecordComponent::getName).toList());
    }

    @Test
    void storedReviewSnapshotIsUsedWithoutRemoteResolution() {
        Review stored = review(88, MediaItemType.MOVIE, 550, null, null,
                Instant.parse("2026-12-19T00:00:00Z"));
        stored.setTitle("Stored title");
        stored.setSubtitle("Stored subtitle");
        stored.setPosterUrl("/stored.jpg");
        stored.setReleaseDate(LocalDate.of(1999, 10, 15));
        stubSinglePage(List.of(stored));

        RecentReviewDto result = service.recent().getFirst();

        assertEquals("Stored title", result.title());
        assertEquals("Stored subtitle", result.subtitle());
        assertEquals("/stored.jpg", result.posterUrl());
        assertEquals("1999-10-15", result.releaseDate());
        verifyNoInteractions(snapshotService);
    }

    private void stubSinglePage(List<Review> reviews) {
        when(repository.findAllByOrderByCreatedAtDescIdDesc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(reviews));
    }

    private static Review review(long id, MediaItemType type, long tmdbId, Integer season,
                                 Integer episode, Instant createdAt) {
        Review review = new Review();
        review.setId(id);
        review.setItemType(type);
        review.setTmdbId(tmdbId);
        review.setSeasonNumber(season);
        review.setEpisodeNumber(episode);
        review.setCreatedAt(createdAt);
        review.setUpdatedAt(createdAt);
        review.setBody("public body");
        review.setWatchedOn(LocalDate.of(2026, 1, 1));
        review.setScore(8);
        User user = new User("private@example.com", "hash", "Author " + id);
        user.setId(1000L + id);
        review.setUser(user);
        return review;
    }
}
