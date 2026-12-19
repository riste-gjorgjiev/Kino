package mk.ukim.finki.wp.kino.user.repository;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {
    String PUBLIC_REVIEW = "mk.ukim.finki.wp.kino.user.entity.ReviewEntryType.REVIEW";
    String WATCH_ENTRY = "mk.ukim.finki.wp.kino.user.entity.ReviewEntryType.WATCH";

    @Query("select r from Review r where r.itemType = :itemType and r.tmdbId = :tmdbId " +
            "and (r.seasonNumber = :seasonNumber or (r.seasonNumber is null and :seasonNumber is null)) " +
            "and (r.episodeNumber = :episodeNumber or (r.episodeNumber is null and :episodeNumber is null)) " +
            "and r.entryType = " + PUBLIC_REVIEW)
    Page<Review> findByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            @Param("itemType") MediaItemType itemType, @Param("tmdbId") Long tmdbId,
            @Param("seasonNumber") Integer seasonNumber, @Param("episodeNumber") Integer episodeNumber,
            Pageable pageable);

    @Query("select r from Review r where r.user.id = :userId and r.entryType = " + PUBLIC_REVIEW)
    Page<Review> findByUserId(@Param("userId") Long userId, Pageable pageable);

    @Query("select r from Review r where r.entryType = " + PUBLIC_REVIEW)
    Page<Review> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);

    Optional<Review> findFirstByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumberAndScoreIsNotNullOrderByCreatedAtDescIdDesc(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    Optional<Review> findFirstByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumberAndScoreIsNotNullAndEntryTypeOrderByCreatedAtDescIdDesc(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber,
            ReviewEntryType entryType);

    @Query("select r from Review r where r.id = :id and r.user.id = :userId and r.entryType = " + PUBLIC_REVIEW)
    Optional<Review> findByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

    @Query("select count(r) from Review r where r.user.id = :userId and r.entryType = " + PUBLIC_REVIEW)
    long countByUserId(@Param("userId") Long userId);

    @Query("select count(r) from Review r where r.itemType = :itemType and r.tmdbId = :tmdbId " +
            "and (r.seasonNumber = :seasonNumber or (r.seasonNumber is null and :seasonNumber is null)) " +
            "and (r.episodeNumber = :episodeNumber or (r.episodeNumber is null and :episodeNumber is null)) " +
            "and r.entryType = " + PUBLIC_REVIEW)
    long countByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            @Param("itemType") MediaItemType itemType, @Param("tmdbId") Long tmdbId,
            @Param("seasonNumber") Integer seasonNumber, @Param("episodeNumber") Integer episodeNumber);

    @Query("select avg(r.score) from Review r where r.itemType = :itemType and r.tmdbId = :tmdbId " +
            "and r.seasonNumber is null and r.episodeNumber is null and r.score is not null and r.entryType = " + PUBLIC_REVIEW)
    Double averageScore(@Param("itemType") MediaItemType itemType, @Param("tmdbId") Long tmdbId);

    /** All diary rows, including private WATCH rows, for personal logCount. */
    long countByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber, Integer episodeNumber);

    List<Review> findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
            Long userId, MediaItemType itemType, Long tmdbId, Integer seasonNumber);

    /** Both public reviews and private WATCH rows are diary events for aggregate/personal counts. */
    @Query("select count(r) from Review r where r.itemType = :itemType and r.tmdbId = :tmdbId " +
            "and r.seasonNumber is null and r.episodeNumber is null " +
            "and (r.entryType = " + PUBLIC_REVIEW + " or r.entryType = " + WATCH_ENTRY + ")")
    long countDiaryByTarget(@Param("itemType") MediaItemType itemType, @Param("tmdbId") Long tmdbId);

    @Query("select r from Review r where r.user.id = :userId and r.tmdbId in :tmdbIds " +
            "and (r.entryType = " + PUBLIC_REVIEW + " or r.entryType = " + WATCH_ENTRY + ") " +
            "order by r.id asc")
    List<Review> findDiaryByUserIdAndTmdbIdIn(@Param("userId") Long userId,
                                              @Param("tmdbIds") Collection<Long> tmdbIds);

    /** Exact-target textual reviews only; WATCH rows never set watched.hasReview. */
    @Query("select r from Review r where r.user.id = :userId and r.tmdbId in :tmdbIds " +
            "and r.entryType = " + PUBLIC_REVIEW + " order by r.id asc")
    List<Review> findReviewsByUserIdAndTmdbIdIn(@Param("userId") Long userId,
                                                @Param("tmdbIds") Collection<Long> tmdbIds);

    @Query(value = "select r from Review r where r.user.id = :userId and r.watchedOn is not null " +
            "and (:startDate is null or r.watchedOn >= :startDate) and (:endDate is null or r.watchedOn < :endDate) " +
            "and (:itemType is null or r.itemType = :itemType) " +
            "and (r.entryType = " + PUBLIC_REVIEW + " or r.entryType = " + WATCH_ENTRY + ")",
            countQuery = "select count(r) from Review r where r.user.id = :userId and r.watchedOn is not null " +
            "and (:startDate is null or r.watchedOn >= :startDate) and (:endDate is null or r.watchedOn < :endDate) " +
            "and (:itemType is null or r.itemType = :itemType) " +
            "and (r.entryType = " + PUBLIC_REVIEW + " or r.entryType = " + WATCH_ENTRY + ")")
    Page<Review> searchDiary(@Param("userId") Long userId,
                             @Param("startDate") LocalDate startDate,
                             @Param("endDate") LocalDate endDate,
                             @Param("itemType") MediaItemType itemType,
                             Pageable pageable);

    @Query("select r from Review r where r.user.id = :userId " +
            "and r.watchedOn >= :startDate and r.watchedOn < :endDate " +
            "and (r.entryType = " + PUBLIC_REVIEW + " or r.entryType = " + WATCH_ENTRY + ")")
    List<Review> findDiaryByUserIdAndWatchedOnRange(@Param("userId") Long userId,
                                                    @Param("startDate") LocalDate startDate,
                                                    @Param("endDate") LocalDate endDate);
}
