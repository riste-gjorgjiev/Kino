package mk.ukim.finki.wp.kino.favorites;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.favorites.dto.AddFavoriteItemRequest;
import mk.ukim.finki.wp.kino.favorites.dto.FavoriteEntryDto;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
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
class FavoriteServiceTest {

    private static final long USER_ID = 7L;
    private static final MediaSnapshotDto SNAPSHOT =
            new MediaSnapshotDto("Fight Club", null, "/p.jpg", "1999-10-15", 8.4);

    @Mock private FavoriteItemRepository repository;
    @Mock private UserRepository userRepository;
    @Mock private MediaSnapshotService snapshotService;

    private FavoriteService service;

    @BeforeEach
    void setUp() {
        service = new FavoriteService(repository, userRepository, snapshotService);
    }

    @Test
    void addingANewFavoriteStoresTheSnapshotAndReportsCreated() {
        User user = new User("a@b.c", "h", "A");
        user.setId(USER_ID);
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(snapshotService.resolve(MediaItemType.MOVIE, 550L, null, null)).thenReturn(SNAPSHOT);
        when(repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.MOVIE, 550L, null, null)).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any(FavoriteItem.class))).thenAnswer(inv -> withId(inv.getArgument(0), 42L));

        FavoriteService.SaveResult result = service.add(USER_ID,
                new AddFavoriteItemRequest(MediaItemType.MOVIE, 550L, null, null));

        assertTrue(result.created());
        assertEquals("Fight Club", result.item().getTitle());
        assertEquals(42L, result.dto().getId());
        assertEquals(550L, result.dto().getDetailId());
    }

    @Test
    void favoritingAgainRefreshesTheSnapshotWithoutCreatingARow() {
        FavoriteItem existing = stored(1L, MediaItemType.MOVIE, 550L);
        when(repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.MOVIE, 550L, null, null)).thenReturn(Optional.of(existing));
        when(snapshotService.resolve(MediaItemType.MOVIE, 550L, null, null)).thenReturn(SNAPSHOT);
        when(repository.save(existing)).thenReturn(existing);

        FavoriteService.SaveResult result = service.add(USER_ID,
                new AddFavoriteItemRequest(MediaItemType.MOVIE, 550L, null, null));

        assertFalse(result.created());
        assertEquals("Fight Club", existing.getTitle());
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void anEpisodeFavoriteKeepsTheParentShowId() {
        User user = new User("a@b.c", "h", "A");
        user.setId(USER_ID);
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(snapshotService.resolve(MediaItemType.EPISODE, 1396L, 1, 2))
                .thenReturn(new MediaSnapshotDto("Breaking Bad — Pilot", "S1E2", null, null, 8.0));
        when(repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.EPISODE, 1396L, 1, 2)).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any(FavoriteItem.class))).thenAnswer(inv -> withId(inv.getArgument(0), 5L));

        FavoriteEntryDto dto = service.add(USER_ID,
                new AddFavoriteItemRequest(MediaItemType.EPISODE, 1396L, 1, 2)).dto();

        assertEquals(MediaItemType.EPISODE, dto.getItemType());
        assertEquals(1396L, dto.getDetailId());
        assertEquals(1, dto.getSeasonNumber());
        assertEquals(2, dto.getEpisodeNumber());
    }

    @Test
    void anEpisodeWithoutNumbersIsRejected() {
        assertThrows(ConflictException.class, () -> service.add(USER_ID,
                new AddFavoriteItemRequest(MediaItemType.EPISODE, 1396L, 1, null)));
        assertThrows(ConflictException.class, () -> service.add(USER_ID,
                new AddFavoriteItemRequest(MediaItemType.MOVIE, 550L, 1, 1)));
    }

    @Test
    void removingAMissingOrForeignFavoriteIsNotFound() {
        when(repository.deleteByIdAndUserId(5L, USER_ID)).thenReturn(0L);
        assertThrows(NotFoundException.class, () -> service.remove(USER_ID, 5L));
    }

    @Test
    void listDefaultsToNewestFirstAndOneBasedPaging() {
        when(repository.findByUserId(eq(USER_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(stored(2L, MediaItemType.MOVIE, 2L)), Pageable.ofSize(20), 25));

        PagedResponseDto<FavoriteEntryDto> result = service.list(USER_ID, 1, null);

        assertEquals(25, result.getTotalResults());
        var captor = org.mockito.ArgumentCaptor.forClass(Pageable.class);
        verify(repository).findByUserId(eq(USER_ID), captor.capture());
        assertEquals(Sort.Direction.DESC, captor.getValue().getSort().getOrderFor("createdAt").getDirection());
    }

    @Test
    void isFavoriteChecksTheOwnerKey() {
        when(repository.existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.TV, 1396L, null, null)).thenReturn(true);

        assertTrue(service.isFavorite(USER_ID, MediaItemType.TV, 1396L));
        verify(repository, never()).existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                anyLong(), any(), anyLong(), eq(1), any());
    }

    private static FavoriteItem stored(long id, MediaItemType type, long tmdbId) {
        FavoriteItem item = new FavoriteItem();
        item.setId(id);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setTitle("Title");
        return item;
    }

    private static FavoriteItem withId(FavoriteItem item, long id) {
        try {
            Field field = FavoriteItem.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(item, id);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        return item;
    }
}
