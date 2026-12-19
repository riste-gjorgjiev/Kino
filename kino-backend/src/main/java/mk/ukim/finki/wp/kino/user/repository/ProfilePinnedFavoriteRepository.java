package mk.ukim.finki.wp.kino.user.repository;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.ProfilePinnedFavorite;
import mk.ukim.finki.wp.kino.user.entity.ProfilePinnedFavoriteId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProfilePinnedFavoriteRepository
        extends JpaRepository<ProfilePinnedFavorite, ProfilePinnedFavoriteId> {
    Optional<ProfilePinnedFavorite> findByUserIdAndSlotPosition(Long userId, Integer slotPosition);

    List<ProfilePinnedFavorite> findByUserIdOrderBySlotPositionAsc(Long userId);

    List<ProfilePinnedFavorite> findByUserIdAndItemTypeAndTmdbId(
            Long userId, MediaItemType itemType, Long tmdbId);

    long deleteByUserIdAndSlotPosition(Long userId, Integer slotPosition);

    long deleteByUserIdAndFavoriteItemId(Long userId, Long favoriteItemId);

    long deleteByUserIdAndItemTypeAndTmdbId(Long userId, MediaItemType itemType, Long tmdbId);
}
