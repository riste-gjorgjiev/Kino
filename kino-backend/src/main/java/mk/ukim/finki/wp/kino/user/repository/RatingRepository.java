package mk.ukim.finki.wp.kino.user.repository;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RatingRepository extends JpaRepository<Rating, Long> {

    Page<Rating> findByUserId(Long userId, Pageable pageable);

    Page<Rating> findByUserIdAndItemType(Long userId, MediaItemType itemType, Pageable pageable);

    /** Single-query delete scoped to the owner; returns 0 when the row is not the caller's. */
    long deleteByIdAndUserId(Long id, Long userId);

    Optional<Rating> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    long countByUserId(Long userId);

    @Query("select avg(r.score) from Rating r where r.user.id = :userId")
    Double averageScoreForUser(@Param("userId") Long userId);

    /** Current ratings only, grouped on the raw 1–10 scale across every full target. */
    @Query("select r.score as score, count(r) as count from Rating r " +
            "where r.user.id = :userId group by r.score order by r.score")
    List<ScoreCountView> findScoreCountsByUser(@Param("userId") Long userId);

    long deleteByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    List<Rating> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber);

    List<Rating> findByUserIdAndTmdbIdInOrderByIdAsc(Long userId, Collection<Long> tmdbIds);

    List<Rating> findByUserIdInAndTmdbIdInOrderByIdDesc(Collection<Long> userIds, Collection<Long> tmdbIds);

    /** Exact movie/TV target only: episode rows and non-null season/episode keys are excluded. */
    @Query("select r.score as score, count(r) as count from Rating r " +
            "where r.itemType = :itemType and r.tmdbId = :tmdbId " +
            "and r.seasonNumber is null and r.episodeNumber is null " +
            "group by r.score order by r.score")
    List<ScoreCountView> findScoreCountsByTarget(@Param("itemType") MediaItemType itemType,
                                                 @Param("tmdbId") Long tmdbId);

    interface ScoreCountView {
        Integer getScore();
        Long getCount();
    }
}
