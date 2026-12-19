package mk.ukim.finki.wp.kino.user.repository;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface WatchedItemRepository extends JpaRepository<WatchedItem, Long> {
    Optional<WatchedItem> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    boolean existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    long deleteByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    List<WatchedItem> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber);

    List<WatchedItem> findByUserIdAndTmdbIdInOrderByIdAsc(Long userId, Collection<Long> tmdbIds);

    long countByUserId(Long userId);

    @Query("""
            select distinct w.tmdbId from WatchedItem w
            where w.user.id = :userId
              and w.itemType = :itemType
              and w.tmdbId in :tmdbIds
              and w.seasonNumber is null
              and w.episodeNumber is null
            order by w.tmdbId asc
            """)
    List<Long> findWatchedTmdbIds(@Param("userId") Long userId,
                                  @Param("itemType") MediaItemType itemType,
                                  @Param("tmdbIds") Collection<Long> tmdbIds);

    @Query("select w from WatchedItem w where w.user.id = :userId " +
            "and w.lastWatchedOn >= :startDate and w.lastWatchedOn < :endDate")
    List<WatchedItem> findByUserIdAndLastWatchedOnRange(@Param("userId") Long userId,
                                                         @Param("startDate") LocalDate startDate,
                                                         @Param("endDate") LocalDate endDate);

    /** Batch local-first legacy metadata lookup; exact owner/target matching happens in the service. */
    List<WatchedItem> findByUserIdInAndTmdbIdInOrderByIdDesc(Collection<Long> userIds, Collection<Long> tmdbIds);

    @Query(value = """
            select w from WatchedItem w
            left join Rating r on r.user.id = w.user.id
              and r.itemType = w.itemType and r.tmdbId = w.tmdbId
              and (r.seasonNumber = w.seasonNumber or (r.seasonNumber is null and w.seasonNumber is null))
              and (r.episodeNumber = w.episodeNumber or (r.episodeNumber is null and w.episodeNumber is null))
            where w.user.id = :userId
              and (:itemType is null or w.itemType = :itemType)
              and (:minRating is null or r.score >= :minRating)
              and (:releaseFrom is null or w.releaseDate >= :releaseFrom)
              and (:releaseTo is null or w.releaseDate < :releaseTo)
            """,
            countQuery = """
            select count(w) from WatchedItem w
            left join Rating r on r.user.id = w.user.id
              and r.itemType = w.itemType and r.tmdbId = w.tmdbId
              and (r.seasonNumber = w.seasonNumber or (r.seasonNumber is null and w.seasonNumber is null))
              and (r.episodeNumber = w.episodeNumber or (r.episodeNumber is null and w.episodeNumber is null))
            where w.user.id = :userId
              and (:itemType is null or w.itemType = :itemType)
              and (:minRating is null or r.score >= :minRating)
              and (:releaseFrom is null or w.releaseDate >= :releaseFrom)
              and (:releaseTo is null or w.releaseDate < :releaseTo)
            """)
    Page<WatchedItem> search(@Param("userId") Long userId,
                             @Param("itemType") MediaItemType itemType,
                             @Param("minRating") Integer minRating,
                             @Param("releaseFrom") LocalDate releaseFrom,
                             @Param("releaseTo") LocalDate releaseTo,
                             Pageable pageable);
}
