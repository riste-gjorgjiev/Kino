package mk.ukim.finki.wp.kino.logs;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;
import mk.ukim.finki.wp.kino.logs.dto.CreateLogRequest;
import mk.ukim.finki.wp.kino.logs.dto.LogResponseDto;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.media.UserMediaWriteService;
import mk.ukim.finki.wp.kino.personal.PersonalStateService;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LogServiceSnapshotTest {
    @Mock private UserMediaWriteService writes;
    @Mock private ReviewRepository reviews;
    @Mock private UserRepository users;
    @Mock private MediaSnapshotService snapshots;
    @Mock private PersonalStateService personal;

    @Test
    void watchWriteAlsoPersistsSnapshotAndPrivateLikedState() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-19T12:00:00Z"), ZoneOffset.UTC);
        User user = new User("a@b.c", "hash", "Alice");
        user.setId(7L);
        MediaSnapshotDto snapshot = new MediaSnapshotDto("Stored movie", null, "/poster.jpg",
                "2020-01-02", 7.5);
        PersonalStateDto previous = new PersonalStateDto(false, false, null, false, 0);
        PersonalStateDto current = new PersonalStateDto(false, true, null, true, 1);
        when(personal.get(eq(7L), any(MediaTarget.class))).thenReturn(previous, current);
        when(snapshots.resolve(MediaItemType.MOVIE, 550L, null, null)).thenReturn(snapshot);
        when(users.getReferenceById(7L)).thenReturn(user);
        when(writes.markWatched(any(), any(), any(), any(), eq(true), eq(true)))
                .thenReturn(new UserMediaWriteService.MarkResult(new WatchedItem(), true, false));
        when(reviews.saveAndFlush(any(Review.class))).thenAnswer(inv -> {
            Review review = inv.getArgument(0);
            review.setId(5L);
            return review;
        });
        LogService service = new LogService(writes, reviews, users, snapshots, personal, clock);

        LogResponseDto response = service.create(7L, new CreateLogRequest(MediaItemType.MOVIE, 550L,
                null, null, LocalDate.of(2026, 12, 18), false, null, null, null, null));

        ArgumentCaptor<Review> captor = ArgumentCaptor.forClass(Review.class);
        verify(reviews).saveAndFlush(captor.capture());
        Review stored = captor.getValue();
        assertEquals(ReviewEntryType.WATCH, stored.getEntryType());
        assertEquals("Stored movie", stored.getTitle());
        assertEquals("/poster.jpg", stored.getPosterUrl());
        assertEquals(LocalDate.of(2020, 1, 2), stored.getReleaseDate());
        assertEquals(7.5, stored.getVoteAverage());
        assertEquals("Stored movie", response.getDiaryEntry().getTitle());
        assertEquals(2020, response.getDiaryEntry().getReleaseYear());
        assertEquals(Boolean.TRUE, response.getDiaryEntry().getLiked());
    }
}
