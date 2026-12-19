package mk.ukim.finki.wp.kino.user.repository;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FavoriteItemRepository extends JpaRepository<FavoriteItem, Long> {

    Page<FavoriteItem> findByUserId(Long userId, Pageable pageable);

    Page<FavoriteItem> findByUserIdAndItemType(Long userId, MediaItemType itemType, Pageable pageable);

    /** Single-query delete scoped to the owner; returns 0 when the row is not the caller's. */
    long deleteByIdAndUserId(Long id, Long userId);

    boolean existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    Optional<FavoriteItem> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    long countByUserId(Long userId);

    long deleteByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    List<FavoriteItem> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber);
}
