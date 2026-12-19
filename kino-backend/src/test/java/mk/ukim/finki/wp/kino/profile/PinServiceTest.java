package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.ForbiddenException;
import mk.ukim.finki.wp.kino.favorites.FavoriteService;
import mk.ukim.finki.wp.kino.profile.dto.PinnedFavoriteDto;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.ProfilePinnedFavorite;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.ProfilePinnedFavoriteRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PinServiceTest {
    private static final long USER_ID = 7L;

    @Mock private ProfilePinnedFavoriteRepository pins;
    @Mock private FavoriteItemRepository favorites;
    @Mock private UserRepository users;
    @Mock private MediaSnapshotService snapshots;

    private PinService service;

    @BeforeEach
    void setUp() {
        service = new PinService(pins, favorites, snapshots);
    }

    @Test
    void slotsZeroAndFiveAreRejected() {
        assertThrows(BadRequestException.class, () -> service.pin(USER_ID, 0, 42L));
        assertThrows(BadRequestException.class, () -> service.pin(USER_ID, 5, 42L));
        assertThrows(BadRequestException.class, () -> service.unpin(USER_ID, 0));
        assertThrows(BadRequestException.class, () -> service.unpin(USER_ID, 5));
        verifyNoInteractions(favorites, snapshots);
    }

    @Test
    void foreignLikeIsForbidden() {
        FavoriteItem foreign = favorite(42L, user(8L), MediaItemType.MOVIE, 550L, "Foreign");
        when(favorites.findById(42L)).thenReturn(Optional.of(foreign));

        assertThrows(ForbiddenException.class, () -> service.pin(USER_ID, 1, 42L));
        verify(pins, never()).saveAndFlush(any());
    }

    @Test
    void episodesCannotBePinned() {
        FavoriteItem episode = favorite(42L, user(USER_ID), MediaItemType.EPISODE, 1396L, "Episode");
        episode.setSeasonNumber(1);
        episode.setEpisodeNumber(2);
        when(favorites.findById(42L)).thenReturn(Optional.of(episode));

        assertThrows(BadRequestException.class, () -> service.pin(USER_ID, 1, 42L));
        verify(pins, never()).saveAndFlush(any());
    }

    @Test
    void replacementUpdatesTheSameSlotAtomicallyWithoutRefreshingCompleteSnapshot() {
        User user = user(USER_ID);
        FavoriteItem oldFavorite = favorite(1L, user, MediaItemType.MOVIE, 100L, "Old");
        FavoriteItem replacement = favorite(42L, user, MediaItemType.TV, 1396L, "Replacement");
        replacement.setSubtitle("Show subtitle");
        replacement.setReleaseDate(LocalDate.of(2008, 1, 20));
        ProfilePinnedFavorite existing = new ProfilePinnedFavorite();
        existing.setUser(user);
        existing.setSlotPosition(1);
        existing.setFavoriteItem(oldFavorite);
        existing.setItemType(MediaItemType.MOVIE);
        existing.setTmdbId(100L);
        existing.setTitle("Old");
        when(favorites.findById(42L)).thenReturn(Optional.of(replacement));
        when(pins.findByUserIdAndSlotPosition(USER_ID, 1)).thenReturn(Optional.of(existing));
        when(pins.saveAndFlush(existing)).thenReturn(existing);

        PinnedFavoriteDto result = service.pin(USER_ID, 1, 42L);

        assertSame(existing, pins.findByUserIdAndSlotPosition(USER_ID, 1).orElseThrow());
        assertEquals(42L, result.getFavoriteItemId());
        assertEquals(MediaItemType.TV, result.getItemType());
        assertEquals(1396L, result.getTmdbId());
        assertEquals("Replacement", result.getTitle());
        assertEquals(2008, result.getReleaseYear());
        verify(snapshots, never()).resolve(any(), anyLong(), any(), any());
        verify(pins).saveAndFlush(existing);
    }

    @Test
    void duplicateTargetInAnotherSlotConflicts() {
        User user = user(USER_ID);
        FavoriteItem favorite = favorite(42L, user, MediaItemType.MOVIE, 550L, "Fight Club");
        ProfilePinnedFavorite otherSlot = new ProfilePinnedFavorite();
        otherSlot.setUser(user);
        otherSlot.setSlotPosition(3);
        otherSlot.setFavoriteItem(favorite);
        otherSlot.setItemType(MediaItemType.MOVIE);
        otherSlot.setTmdbId(550L);
        when(favorites.findById(42L)).thenReturn(Optional.of(favorite));
        when(pins.findByUserIdAndItemTypeAndTmdbId(USER_ID, MediaItemType.MOVIE, 550L))
                .thenReturn(List.of(otherSlot));

        ConflictException error = assertThrows(ConflictException.class, () -> service.pin(USER_ID, 1, 42L));
        assertTrue(error.getMessage().contains("slot 3"));
        verify(pins, never()).saveAndFlush(any());
    }

    @Test
    void incompleteLegacySnapshotIsResolvedOnTheServer() {
        User user = user(USER_ID);
        FavoriteItem favorite = favorite(42L, user, MediaItemType.MOVIE, 550L, null);
        when(favorites.findById(42L)).thenReturn(Optional.of(favorite));
        when(snapshots.resolve(MediaItemType.MOVIE, 550L, null, null)).thenReturn(
                new MediaSnapshotDto("Resolved", "subtitle", "/poster.jpg", "1999-10-15", 8.4));
        when(pins.saveAndFlush(any(ProfilePinnedFavorite.class))).thenAnswer(inv -> inv.getArgument(0));

        PinnedFavoriteDto result = service.pin(USER_ID, 2, 42L);

        assertEquals("Resolved", result.getTitle());
        assertEquals("/poster.jpg", result.getPosterUrl());
        assertEquals(1999, result.getReleaseYear());
    }

    @Test
    void deleteIsIdempotentAndDoesNotUnlike() {
        service.unpin(USER_ID, 4);
        service.unpin(USER_ID, 4);

        verify(pins, times(2)).deleteByUserIdAndSlotPosition(USER_ID, 4);
        verifyNoInteractions(favorites, snapshots);
    }

    @Test
    void removingALikeAlsoRemovesItsPinInTheSameServiceTransaction() {
        when(favorites.deleteByIdAndUserId(42L, USER_ID)).thenReturn(1L);
        FavoriteService favoriteService = new FavoriteService(favorites, users, snapshots, pins);

        favoriteService.remove(USER_ID, 42L);

        InOrder order = inOrder(pins, favorites);
        order.verify(pins).deleteByUserIdAndFavoriteItemId(USER_ID, 42L);
        order.verify(favorites).deleteByIdAndUserId(42L, USER_ID);
    }

    private static FavoriteItem favorite(long id, User user, MediaItemType type, long tmdbId, String title) {
        FavoriteItem favorite = new FavoriteItem();
        favorite.setId(id);
        favorite.setUser(user);
        favorite.setItemType(type);
        favorite.setTmdbId(tmdbId);
        favorite.setTitle(title);
        favorite.setPosterUrl("/old.jpg");
        return favorite;
    }

    private static User user(long id) {
        User user = new User("user" + id + "@example.com", "hash", "User " + id);
        user.setId(id);
        return user;
    }
}
