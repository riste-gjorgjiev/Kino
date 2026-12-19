package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.ForbiddenException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.profile.dto.PinnedFavoriteDto;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.ProfilePinnedFavorite;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.ProfilePinnedFavoriteRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Atomic replacement of one of the caller's four like-backed profile pins. */
@Service
public class PinService {
    private final ProfilePinnedFavoriteRepository pins;
    private final FavoriteItemRepository favorites;
    private final MediaSnapshotService snapshotService;

    public PinService(ProfilePinnedFavoriteRepository pins,
                      FavoriteItemRepository favorites,
                      MediaSnapshotService snapshotService) {
        this.pins = pins;
        this.favorites = favorites;
        this.snapshotService = snapshotService;
    }

    @Transactional
    public PinnedFavoriteDto pin(Long userId, int slotPosition, long favoriteItemId) {
        validateSlot(slotPosition);
        FavoriteItem favorite = favorites.findById(favoriteItemId)
                .orElseThrow(() -> new NotFoundException("Favorite " + favoriteItemId + " was not found"));
        if (favorite.getUser() == null || !userId.equals(favorite.getUser().getId())) {
            throw new ForbiddenException("Favorite " + favoriteItemId + " belongs to another user");
        }
        if (favorite.getItemType() != MediaItemType.MOVIE && favorite.getItemType() != MediaItemType.TV) {
            throw new BadRequestException("Only MOVIE and TV favorites can be pinned");
        }

        ProfilePinnedFavorite pin = pins.findByUserIdAndSlotPosition(userId, slotPosition).orElse(null);
        List<ProfilePinnedFavorite> sameTarget = pins.findByUserIdAndItemTypeAndTmdbId(
                userId, favorite.getItemType(), favorite.getTmdbId());
        if (sameTarget != null) {
            for (ProfilePinnedFavorite other : sameTarget) {
                if (other != null && other.getSlotPosition() != slotPosition) {
                    throw new ConflictException("This favorite is already pinned in slot " + other.getSlotPosition());
                }
            }
        }

        boolean created = pin == null;
        if (created) {
            pin = new ProfilePinnedFavorite();
            pin.setUser(favorite.getUser());
            pin.setSlotPosition(slotPosition);
        }
        pin.setFavoriteItem(favorite);
        pin.setItemType(favorite.getItemType());
        pin.setTmdbId(favorite.getTmdbId());
        if (favorite.getTitle() == null || favorite.getTitle().isBlank()) {
            MediaSnapshotDto resolved = snapshotService.resolve(favorite.getItemType(), favorite.getTmdbId(), null, null);
            pin.applySnapshot(resolved);
        } else {
            // A complete like snapshot is authoritative; do not call TMDB merely to refresh it.
            pin.copySnapshot(favorite);
        }

        try {
            return PinnedFavoriteMapper.toDto(pins.saveAndFlush(pin));
        } catch (DataIntegrityViolationException ex) {
            // The database constraints close replacement/duplicate races atomically.
            throw new ConflictException("The favorite is already pinned or the slot was concurrently replaced");
        }
    }

    /** Idempotent: deleting an empty slot succeeds and never removes the source like. */
    @Transactional
    public void unpin(Long userId, int slotPosition) {
        validateSlot(slotPosition);
        pins.deleteByUserIdAndSlotPosition(userId, slotPosition);
    }

    private static void validateSlot(int slotPosition) {
        if (slotPosition < 1 || slotPosition > 4) {
            throw new BadRequestException("slot must be between 1 and 4");
        }
    }
}
