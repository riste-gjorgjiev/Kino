package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.media.UserMediaWriteService;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.reviews.dto.SaveReviewRequest;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReviewSnapshotWriteTest {
    @Mock private ReviewRepository reviews;
    @Mock private UserRepository users;
    @Mock private UserMediaWriteService writes;
    @Mock private MediaSnapshotService snapshots;

    @Test
    void directReviewWritePersistsAndReturnsAuthoritativeSnapshot() {
        User user = new User("a@b.c", "hash", "Alice");
        user.setId(7L);
        MediaSnapshotDto snapshot = new MediaSnapshotDto("Fight Club", "snapshot subtitle", "/poster.jpg",
                "1999-10-15", 8.4);
        when(users.getReferenceById(7L)).thenReturn(user);
        when(snapshots.resolve(MediaItemType.MOVIE, 550L, null, null)).thenReturn(snapshot);
        when(reviews.saveAndFlush(any(Review.class))).thenAnswer(inv -> {
            Review review = inv.getArgument(0);
            review.setId(3L);
            return review;
        });
        ReviewService service = new ReviewService(reviews, users);
        ReflectionTestUtils.setField(service, "writes", writes);
        ReflectionTestUtils.setField(service, "snapshotService", snapshots);

        ReviewDto result = service.create(7L, new SaveReviewRequest(MediaItemType.MOVIE, 550L, null, null,
                "body", 9, LocalDate.of(2026, 12, 18), false));

        ArgumentCaptor<Review> captor = ArgumentCaptor.forClass(Review.class);
        verify(reviews).saveAndFlush(captor.capture());
        Review stored = captor.getValue();
        assertEquals("Fight Club", stored.getTitle());
        assertEquals("snapshot subtitle", stored.getSubtitle());
        assertEquals("/poster.jpg", stored.getPosterUrl());
        assertEquals(LocalDate.of(1999, 10, 15), stored.getReleaseDate());
        assertEquals(8.4, stored.getVoteAverage());
        assertEquals("Fight Club", result.getTitle());
        assertEquals("snapshot subtitle", result.getSubtitle());
        assertEquals("/poster.jpg", result.getPosterUrl());
        assertEquals("1999-10-15", result.getReleaseDate());
        assertEquals(1999, result.getReleaseYear());
        assertEquals(4.5, result.getRatingStars());
        verify(writes).markWatched(any(), any(), eq(snapshot), any(), eq(true), eq(true));
        verify(writes).upsertRating(any(), any(), eq(9), eq(snapshot));
    }

    @Test
    void storedSnapshotMapsWithoutRemoteReconciliation() {
        Review review = new Review();
        review.setId(4L);
        review.setItemType(MediaItemType.MOVIE);
        review.setTmdbId(550L);
        review.setBody("body");
        review.setScore(9);
        review.setTitle("Stored title");
        review.setPosterUrl("/stored.jpg");
        review.setReleaseDate(LocalDate.of(2001, 2, 3));

        ReviewDto dto = ReviewService.toDto(review, null);

        assertEquals("Stored title", dto.getTitle());
        assertEquals("/stored.jpg", dto.getPosterUrl());
        assertEquals(2001, dto.getReleaseYear());
        assertNull(dto.getLiked());
        assertEquals(4.5, dto.getRatingStars());
    }
}
