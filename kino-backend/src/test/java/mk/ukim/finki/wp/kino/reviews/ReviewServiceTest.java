package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.ForbiddenException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewPageDto;
import mk.ukim.finki.wp.kino.reviews.dto.SaveReviewRequest;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.lang.reflect.Field;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReviewServiceTest {

    private static final long USER_ID = 7L;
    private static final long OTHER_ID = 8L;

    @Mock private ReviewRepository repository;
    @Mock private UserRepository userRepository;

    private ReviewService service;

    @BeforeEach
    void setUp() {
        service = new ReviewService(repository, userRepository);
    }

    private SaveReviewRequest request(String body, Integer score, LocalDate watchedOn, boolean rewatch) {
        return new SaveReviewRequest(MediaItemType.MOVIE, 550L, null, null, body, score, watchedOn, rewatch);
    }

    @Test
    void creatingAnEntryStoresContentAndReturnsMine() {
        User user = user(USER_ID, "Riste");
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(repository.saveAndFlush(any(Review.class))).thenAnswer(inv -> withId(inv.getArgument(0), 3L, user));

        ReviewDto dto = service.create(USER_ID,
                request("  Watched on a rainy night.  ", 9, LocalDate.of(2026, 12, 17), false));

        assertEquals(3L, dto.getId());
        assertEquals("Watched on a rainy night.", dto.getBody());
        assertEquals(9, dto.getScore());
        assertEquals(4.5, dto.getRatingStars());
        assertEquals(LocalDate.of(2026, 12, 17), dto.getWatchedOn());
        assertTrue(dto.isMine());
        assertEquals("Riste", dto.getAuthorDisplayName());
    }

    @Test
    void aMissingWatchedDateDefaultsToToday() {
        User user = user(USER_ID, "Riste");
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(repository.saveAndFlush(any(Review.class))).thenAnswer(inv -> withId(inv.getArgument(0), 4L, user));

        ReviewDto dto = service.create(USER_ID, request("Text", null, null, true));

        assertEquals(LocalDate.now(), dto.getWatchedOn());
        assertTrue(dto.isRewatch());
        assertNull(dto.getScore());
        assertNull(dto.getRatingStars());
    }

    @Test
    void aRewatchIsASecondEntryNotAnUpdate() {
        // Two separate creates both go through saveAndFlush: the log has no owner key.
        User user = user(USER_ID, "Riste");
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(repository.saveAndFlush(any(Review.class)))
                .thenAnswer(inv -> withId(inv.getArgument(0), 1L, user))
                .thenAnswer(inv -> withId(inv.getArgument(0), 2L, user));

        ReviewDto first = service.create(USER_ID, request("First watch", 7, LocalDate.of(2020, 1, 1), false));
        ReviewDto again = service.create(USER_ID, request("Rewatch", 9, LocalDate.of(2026, 12, 17), true));

        assertNotEquals(first.getId(), again.getId());
        verify(repository, times(2)).saveAndFlush(any(Review.class));
        verify(repository, never()).save(any());
    }

    @Test
    void updatingOwnEntryChangesContentAndDate() {
        Review review = stored(5L, USER_ID, "Old body", LocalDate.of(2020, 1, 1));
        when(repository.findByIdAndUserId(5L, USER_ID)).thenReturn(Optional.of(review));
        when(repository.save(review)).thenReturn(review);

        ReviewDto dto = service.update(USER_ID, 5L,
                request("New body", 3, LocalDate.of(2026, 12, 15), true));

        assertEquals("New body", dto.getBody());
        assertEquals(3, dto.getScore());
        assertEquals(LocalDate.of(2026, 12, 15), dto.getWatchedOn());
        assertTrue(dto.isRewatch());
    }

    @Test
    void updatingSomeoneElsesEntryIsForbidden() {
        Review other = stored(5L, OTHER_ID, "Not yours", LocalDate.now());
        when(repository.findByIdAndUserId(5L, USER_ID)).thenReturn(Optional.empty());
        when(repository.findById(5L)).thenReturn(Optional.of(other));

        assertThrows(ForbiddenException.class, () -> service.update(USER_ID, 5L, request("Hijack", null, null, false)));
    }

    @Test
    void deletingAMissingEntryIsNotFound() {
        when(repository.findByIdAndUserId(5L, USER_ID)).thenReturn(Optional.empty());
        when(repository.findById(5L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class, () -> service.delete(USER_ID, 5L));
    }

    @Test
    void deletingSomeoneElsesEntryIsForbidden() {
        Review other = stored(5L, OTHER_ID, "Not yours", LocalDate.now());
        when(repository.findByIdAndUserId(5L, USER_ID)).thenReturn(Optional.empty());
        when(repository.findById(5L)).thenReturn(Optional.of(other));

        assertThrows(ForbiddenException.class, () -> service.delete(USER_ID, 5L));
        verify(repository, never()).delete(any());
    }

    @Test
    void listingForATitleReturnsEntriesPlusSummaryAndMarksMine() {
        Review mine = stored(1L, USER_ID, "Mine", LocalDate.of(2026, 12, 1));
        Review theirs = stored(2L, OTHER_ID, "Theirs", LocalDate.of(2026, 11, 1));
        when(repository.findByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                eq(MediaItemType.MOVIE), eq(550L), eq(null), eq(null), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(mine, theirs), Pageable.ofSize(20), 2));
        when(repository.countByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(MediaItemType.MOVIE, 550L, null, null))
                .thenReturn(2L);
        when(repository.averageScore(MediaItemType.MOVIE, 550L)).thenReturn(8.0);

        ReviewPageDto page = service.listForTitle(USER_ID, MediaItemType.MOVIE, 550L, null, null, 1);

        assertEquals(2, page.getTotalResults());
        assertTrue(page.getItems().get(0).isMine());
        assertFalse(page.getItems().get(1).isMine());
        assertEquals(2L, page.getSummary().getCount());
        assertEquals(8.0, page.getSummary().getAverageScore());
    }

    @Test
    void listingAnEpisodeSkipsTheTitleAverage() {
        when(repository.findByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                eq(MediaItemType.EPISODE), eq(1396L), eq(1), eq(2), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), Pageable.ofSize(20), 0));
        when(repository.countByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(MediaItemType.EPISODE, 1396L, 1, 2))
                .thenReturn(0L);

        ReviewPageDto page = service.listForTitle(USER_ID, MediaItemType.EPISODE, 1396L, 1, 2, 1);

        assertNull(page.getSummary().getAverageScore());
        verify(repository, never()).averageScore(any(), anyLong());
    }

    @Test
    void myLogIsPagedNewestFirst() {
        when(repository.findByUserId(eq(USER_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(stored(1L, USER_ID, "x", LocalDate.now())), Pageable.ofSize(20), 1));

        PagedResponseDto<ReviewDto> page = service.listMine(USER_ID, 1);

        assertEquals(1, page.getTotalResults());
        assertTrue(page.getItems().get(0).isMine());
    }

    private static User user(long id, String name) {
        User user = new User("a@b.c", "h", name);
        user.setId(id);
        return user;
    }

    private static Review stored(long id, long authorId, String body, LocalDate watchedOn) {
        User author = user(authorId, authorId == USER_ID ? "Riste" : "Someone");
        Review review = new Review();
        review.setId(id);
        review.setUser(author);
        review.setItemType(MediaItemType.MOVIE);
        review.setTmdbId(550L);
        review.setBody(body);
        review.setWatchedOn(watchedOn);
        return review;
    }

    private static Review withId(Review review, long id, User author) {
        try {
            Field idField = Review.class.getDeclaredField("id");
            idField.setAccessible(true);
            idField.set(review, id);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        review.setUser(author);
        return review;
    }
}
