package mk.ukim.finki.wp.kino.ratings;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.ratings.dto.RateItemRequest;
import mk.ukim.finki.wp.kino.ratings.dto.RatingEntryDto;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.lang.reflect.Field;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RatingServiceTest {

    private static final long USER_ID = 7L;
    private static final MediaSnapshotDto SNAPSHOT =
            new MediaSnapshotDto("Fight Club", null, "/p.jpg", "1999-10-15", 8.4);

    @Mock private RatingRepository repository;
    @Mock private UserRepository userRepository;
    @Mock private MediaSnapshotService snapshotService;

    private RatingService service;

    @BeforeEach
    void setUp() {
        service = new RatingService(repository, userRepository, snapshotService);
    }

    @Test
    void aFirstRatingIsCreatedWithTheScore() {
        User user = new User("a@b.c", "h", "A");
        user.setId(USER_ID);
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(snapshotService.resolve(MediaItemType.MOVIE, 550L, null, null)).thenReturn(SNAPSHOT);
        when(repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.MOVIE, 550L, null, null)).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any(Rating.class))).thenAnswer(inv -> withId(inv.getArgument(0), 9L));

        RatingService.SaveResult result = service.rate(USER_ID, new RateItemRequest(
                MediaItemType.MOVIE, 550L, null, null, 8));

        assertTrue(result.created());
        assertEquals(8, result.dto().getScore());
        assertEquals(9L, result.dto().getId());
        assertEquals("Fight Club", result.dto().getTitle());
    }

    @Test
    void ratingAgainReplacesTheScore() {
        Rating existing = stored(3L, MediaItemType.MOVIE, 550L, 6);
        when(repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.MOVIE, 550L, null, null)).thenReturn(Optional.of(existing));
        when(snapshotService.resolve(MediaItemType.MOVIE, 550L, null, null)).thenReturn(SNAPSHOT);
        when(repository.save(existing)).thenReturn(existing);

        RatingService.SaveResult result = service.rate(USER_ID, new RateItemRequest(
                MediaItemType.MOVIE, 550L, null, null, 3));

        assertFalse(result.created());
        assertEquals(3, existing.getScore());
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void anEpisodeRatingKeepsSeasonAndEpisode() {
        User user = new User("a@b.c", "h", "A");
        user.setId(USER_ID);
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(snapshotService.resolve(MediaItemType.EPISODE, 1396L, 1, 2))
                .thenReturn(new MediaSnapshotDto("Breaking Bad — Pilot", "S1E2", null, null, 8.0));
        when(repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.EPISODE, 1396L, 1, 2)).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any(Rating.class))).thenAnswer(inv -> withId(inv.getArgument(0), 5L));

        RatingEntryDto dto = service.rate(USER_ID, new RateItemRequest(
                MediaItemType.EPISODE, 1396L, 1, 2, 9)).dto();

        assertEquals(1396L, dto.getDetailId());
        assertEquals(1, dto.getSeasonNumber());
        assertEquals(2, dto.getEpisodeNumber());
        assertEquals(9, dto.getScore());
    }

    @Test
    void anEpisodeWithoutNumbersIsRejected() {
        assertThrows(ConflictException.class, () -> service.rate(USER_ID,
                new RateItemRequest(MediaItemType.EPISODE, 1396L, null, 2, 5)));
    }

    @Test
    void clearingAMissingOrForeignRatingIsNotFound() {
        when(repository.deleteByIdAndUserId(5L, USER_ID)).thenReturn(0L);
        assertThrows(NotFoundException.class, () -> service.clear(USER_ID, 5L));
    }

    @Test
    void findScoreReturnsTheUsersScoreOrNull() {
        when(repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.MOVIE, 550L, null, null))
                .thenReturn(Optional.of(stored(1L, MediaItemType.MOVIE, 550L, 7)));
        when(repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.TV, 1396L, null, null)).thenReturn(Optional.empty());

        assertEquals(7, service.findScore(USER_ID, MediaItemType.MOVIE, 550L));
        assertNull(service.findScore(USER_ID, MediaItemType.TV, 1396L));
    }

    @Test
    void listIsNewestUpdatedFirst() {
        when(repository.findByUserIdAndItemType(eq(USER_ID), eq(MediaItemType.MOVIE), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(stored(2L, MediaItemType.MOVIE, 2L, 5)), Pageable.ofSize(20), 1));

        PagedResponseDto<RatingEntryDto> result = service.list(USER_ID, 1, MediaItemType.MOVIE);

        assertEquals(1, result.getTotalResults());
        var captor = org.mockito.ArgumentCaptor.forClass(Pageable.class);
        verify(repository).findByUserIdAndItemType(eq(USER_ID), eq(MediaItemType.MOVIE), captor.capture());
        assertEquals(Sort.Direction.DESC, captor.getValue().getSort().getOrderFor("updatedAt").getDirection());
    }

    private static Rating stored(long id, MediaItemType type, long tmdbId, int score) {
        Rating rating = new Rating();
        rating.setId(id);
        rating.setItemType(type);
        rating.setTmdbId(tmdbId);
        rating.setTitle("Title");
        rating.setScore(score);
        return rating;
    }

    private static Rating withId(Rating rating, long id) {
        try {
            Field field = Rating.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(rating, id);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        return rating;
    }
}
