package mk.ukim.finki.wp.kino.user.repository;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface WatchlistItemRepository extends JpaRepository<WatchlistItem, Long> {

    Page<WatchlistItem> findByUserId(Long userId, Pageable pageable);

    Page<WatchlistItem> findByUserIdAndItemType(Long userId, MediaItemType itemType, Pageable pageable);

    Optional<WatchlistItem> findByIdAndUserId(Long id, Long userId);

    /** Single-query delete scoped to the owner; returns 0 when the row is not the caller's. */
    long deleteByIdAndUserId(Long id, Long userId);

    boolean existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    Optional<WatchlistItem> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    long countByUserId(Long userId);

    long deleteByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    List<WatchlistItem> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber);

    List<WatchlistItem> findByUserIdAndTmdbIdInOrderByIdAsc(Long userId, Collection<Long> tmdbIds);

    List<WatchlistItem> findByUserIdInAndTmdbIdInOrderByIdDesc(Collection<Long> userIds, Collection<Long> tmdbIds);
}