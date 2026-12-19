package mk.ukim.finki.wp.kino.user.repository;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.Review;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    /** All reviews for one title, newest watched date first. */
    Page<Review> findByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber, Pageable pageable);

    Page<Review> findByUserId(Long userId, Pageable pageable);

    /** Public recent feed source, newest review first with a deterministic id tie-break. */
    Page<Review> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);

    /** Latest scored entry for one target, scoped to its author (home activity). */
    Optional<Review> findFirstByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumberAndScoreIsNotNullOrderByCreatedAtDescIdDesc(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    /** One entry, scoped to its author (edit/delete). */
    Optional<Review> findByIdAndUserId(Long id, Long userId);

    long countByUserId(Long userId);

    long countByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    @Query("""
            select avg(r.score) from Review r
            where r.itemType = :itemType and r.tmdbId = :tmdbId
              and r.seasonNumber is null and r.episodeNumber is null and r.score is not null
            """)
    Double averageScore(@Param("itemType") MediaItemType itemType, @Param("tmdbId") Long tmdbId);
}
