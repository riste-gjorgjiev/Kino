package mk.ukim.finki.wp.kino.watchlist;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import mk.ukim.finki.wp.kino.watchlist.dto.AddWatchlistItemRequest;
import mk.ukim.finki.wp.kino.watchlist.dto.WatchlistEntryDto;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.lang.reflect.Field;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WatchlistServiceTest {

    private static final long USER_ID = 7L;

    @Mock
    private WatchlistItemRepository itemRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private MediaSnapshotService snapshotService;

    private WatchlistService service;

    @BeforeEach
    void setUp() {
        service = new WatchlistService(itemRepository, userRepository, snapshotService);
    }

    @Test
    void addingANewMovieResolvesSnapshotAndCreates() {
        User user = new User("a@b.c", "h", "A");
        user.setId(USER_ID);
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(itemRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.MOVIE, 550L, null, null)).thenReturn(Optional.empty());
        when(snapshotService.resolve(MediaItemType.MOVIE, 550L, null, null))
                .thenReturn(new MediaSnapshotDto("Fight Club", null, "https://img/p.jpg", "1999-10-15", 8.4));
        when(itemRepository.saveAndFlush(any(WatchlistItem.class))).thenAnswer(inv -> withId(inv.getArgument(0), 42L));

        WatchlistService.SaveResult result = service.add(USER_ID, new AddWatchlistItemRequest(MediaItemType.MOVIE, 550L, null, null));

        assertTrue(result.created());
        assertEquals(42L, result.item().getId());
        assertEquals("Fight Club", result.item().getTitle());
        assertNull(result.item().getSeasonNumber());

        WatchlistEntryDto dto = result.dto();
        assertEquals(MediaType.MOVIE, dto.getMediaType());
        assertEquals(550L, dto.getDetailId());
        assertEquals("1999-10-15", dto.getReleaseDate());
    }

    @Test
    void addingTheSameTitleAgainIsIdempotentAndRefreshesTheSnapshot() throws Exception {
        WatchlistItem existing = stored(1L, MediaItemType.MOVIE, 550L, null, null);
        existing.setTitle("Old title");
        when(itemRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.MOVIE, 550L, null, null)).thenReturn(Optional.of(existing));
        when(snapshotService.resolve(MediaItemType.MOVIE, 550L, null, null))
                .thenReturn(new MediaSnapshotDto("New title", null, null, "1999-10-15", 8.5));
        when(itemRepository.save(existing)).thenReturn(existing);

        WatchlistService.SaveResult result = service.add(USER_ID, new AddWatchlistItemRequest(MediaItemType.MOVIE, 550L, null, null));

        assertFalse(result.created());
        assertEquals(1L, result.item().getId());
        assertEquals("New title", result.item().getTitle());
        verify(itemRepository, never()).saveAndFlush(any());
    }

    @Test
    void addingAnEpisodeRequiresSeasonAndEpisodeNumbers() {
        assertThrows(ConflictException.class, () ->
                service.add(USER_ID, new AddWatchlistItemRequest(MediaItemType.EPISODE, 1396L, null, 2)));
        assertThrows(ConflictException.class, () ->
                service.add(USER_ID, new AddWatchlistItemRequest(MediaItemType.EPISODE, 1396L, 1, null)));
        verifyNoInteractions(snapshotService);
    }

    @Test
    void moviesCannotCarrySeasonNumbers() {
        assertThrows(ConflictException.class, () ->
                service.add(USER_ID, new AddWatchlistItemRequest(MediaItemType.MOVIE, 550L, 1, 2)));
    }

    @Test
    void addingAnEpisodeStoresParentShowId() {
        User user = new User("a@b.c", "h", "A");
        user.setId(USER_ID);
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(snapshotService.resolve(MediaItemType.EPISODE, 1396L, 1, 2))
                .thenReturn(new MediaSnapshotDto("Breaking Bad — Cat's in the Bag...", "S1E2", null, "2008-01-27", 8.1));
        when(itemRepository.saveAndFlush(any(WatchlistItem.class))).thenAnswer(inv -> withId(inv.getArgument(0), 99L));

        WatchlistService.SaveResult result = service.add(USER_ID, new AddWatchlistItemRequest(MediaItemType.EPISODE, 1396L, 1, 2));

        assertEquals(1396L, result.item().getParentTmdbId());
        assertEquals(1, result.item().getSeasonNumber());
        assertEquals(2, result.item().getEpisodeNumber());

        WatchlistEntryDto dto = result.dto();
        assertEquals(MediaType.TV, dto.getMediaType());
        assertEquals(1396L, dto.getDetailId());
        assertEquals("S1E2", dto.getSubtitle());
    }

    @Test
    void removingOwnItemDeletesItInOneQuery() {
        when(itemRepository.deleteByIdAndUserId(5L, USER_ID)).thenReturn(1L);

        service.remove(USER_ID, 5L);

        verify(itemRepository).deleteByIdAndUserId(5L, USER_ID);
        verify(itemRepository, never()).findByIdAndUserId(anyLong(), anyLong());
    }

    @Test
    void removingSomeoneElsesOrMissingItemIsNotFound() {
        when(itemRepository.deleteByIdAndUserId(5L, USER_ID)).thenReturn(0L);

        assertThrows(NotFoundException.class, () -> service.remove(USER_ID, 5L));
    }

    @Test
    void countDelegatesToTheRepository() {
        when(itemRepository.countByUserId(USER_ID)).thenReturn(12L);

        assertEquals(12L, service.count(USER_ID));
    }

    @Test
    void listingDefaultsToNewestFirstAndOneBasedPaging() {
        WatchlistItem newer = stored(2L, MediaItemType.MOVIE, 2L, null, null);
        WatchlistItem older = stored(1L, MediaItemType.MOVIE, 1L, null, null);
        Page<WatchlistItem> page = new PageImpl<>(List.of(newer, older), Pageable.ofSize(20), 25);
        when(itemRepository.findByUserId(eq(USER_ID), any(Pageable.class))).thenReturn(page);

        PagedResponseDto<WatchlistEntryDto> result = service.list(USER_ID, 1, null, "desc", null);

        assertEquals(1, result.getPage());
        assertEquals(2, result.getTotalPages());
        assertEquals(25, result.getTotalResults());
        assertEquals(2L, result.getItems().get(0).getTmdbId());

        var pageableCaptor = org.mockito.ArgumentCaptor.forClass(Pageable.class);
        verify(itemRepository).findByUserId(eq(USER_ID), pageableCaptor.capture());
        Sort sort = pageableCaptor.getValue().getSort();
        assertEquals(Sort.Direction.DESC, sort.getOrderFor("createdAt").getDirection());
    }

    @Test
    void listingWithTypeFilterUsesTypedQueryAndTitleSort() {
        when(itemRepository.findByUserIdAndItemType(eq(USER_ID), eq(MediaItemType.EPISODE), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), Pageable.ofSize(20), 0));

        service.list(USER_ID, 3, "title", "asc", MediaItemType.EPISODE);

        var captor = org.mockito.ArgumentCaptor.forClass(Pageable.class);
        verify(itemRepository).findByUserIdAndItemType(eq(USER_ID), eq(MediaItemType.EPISODE), captor.capture());
        assertEquals(2, captor.getValue().getPageNumber());
        assertEquals(Sort.Direction.ASC, captor.getValue().getSort().getOrderFor("title").getDirection());
    }

    @Test
    void isSavedChecksTheOwnerKey() {
        when(itemRepository.existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                USER_ID, MediaItemType.TV, 1396L, null, null)).thenReturn(true);

        assertTrue(service.isSaved(USER_ID, MediaItemType.TV, 1396L));
        verify(itemRepository, never()).existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                anyLong(), any(), anyLong(), eq(1), any());
    }

    private static WatchlistItem stored(long id, MediaItemType type, long tmdbId, Integer season, Integer episode) {
        WatchlistItem item = new WatchlistItem();
        item.setId(id);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Title");
        return item;
    }

    private static WatchlistItem withId(WatchlistItem item, long id) {
        try {
            Field field = WatchlistItem.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(item, id);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        return item;
    }
}
