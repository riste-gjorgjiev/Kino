package mk.ukim.finki.wp.kino.diary;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.reviews.ReviewMetadataService;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DiaryServiceTest {
    @Mock private ReviewRepository reviews;
    @Mock private ReviewMetadataService metadata;

    @Test
    void listUsesYearRangeStableSortAndBatchMetadataAndLikes() {
        User user = new User("a@b.c", "hash", "Alice");
        user.setId(7L);
        Review review = new Review();
        review.setId(11L);
        review.setUser(user);
        review.setItemType(MediaItemType.EPISODE);
        review.setTmdbId(1396L);
        review.setParentTmdbId(1396L);
        review.setSeasonNumber(1);
        review.setEpisodeNumber(2);
        review.setEntryType(ReviewEntryType.REVIEW);
        review.setBody("historical");
        review.setScore(9);
        review.setWatchedOn(LocalDate.of(2026, 5, 2));
        review.setCreatedAt(Instant.parse("2026-05-02T10:00:00Z"));
        review.setUpdatedAt(review.getCreatedAt());
        MediaTarget target = new MediaTarget(MediaItemType.EPISODE, 1396L, 1, 2);
        MediaSnapshotDto snapshot = new MediaSnapshotDto("Show — Episode", "S1E2", "/still.jpg",
                "2008-01-21", 8.0);
        when(reviews.searchDiary(eq(7L), eq(LocalDate.of(2026, 1, 1)),
                eq(LocalDate.of(2027, 1, 1)), eq(MediaItemType.EPISODE), any(Pageable.class)))
                .thenAnswer(inv -> {
                    Pageable pageable = inv.getArgument(4);
                    return new PageImpl<>(List.of(review), pageable, 1);
                });
        when(metadata.snapshots(List.of(review))).thenReturn(Map.of(review, snapshot));
        when(metadata.likedTargets(7L, List.of(review))).thenReturn(Set.of(target));
        DiaryService service = new DiaryService(reviews, metadata);

        PagedResponseDto<ReviewDto> result = service.list(7L, 2, 2026, MediaItemType.EPISODE);

        assertEquals(2, result.getPage());
        ReviewDto dto = result.getItems().getFirst();
        assertEquals(9, dto.getScore());
        assertEquals(4.5, dto.getRatingStars());
        assertEquals("Show — Episode", dto.getTitle());
        assertEquals(2008, dto.getReleaseYear());
        assertEquals(1, dto.getSeasonNumber());
        assertEquals(2, dto.getEpisodeNumber());
        assertEquals(Boolean.TRUE, dto.getLiked());

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(reviews).searchDiary(eq(7L), eq(LocalDate.of(2026, 1, 1)),
                eq(LocalDate.of(2027, 1, 1)), eq(MediaItemType.EPISODE), captor.capture());
        Pageable pageable = captor.getValue();
        assertEquals(1, pageable.getPageNumber());
        assertEquals(Sort.Order.desc("watchedOn"), pageable.getSort().getOrderFor("watchedOn"));
        assertEquals(Sort.Order.desc("createdAt"), pageable.getSort().getOrderFor("createdAt"));
        assertEquals(Sort.Order.desc("id"), pageable.getSort().getOrderFor("id"));
    }
}
