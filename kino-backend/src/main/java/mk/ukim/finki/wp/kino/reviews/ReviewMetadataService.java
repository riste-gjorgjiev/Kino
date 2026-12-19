package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Batch review-card metadata and current-like hydration. Stored review snapshots win;
 * legacy rows use their author's exact-target local rows before a tightly bounded,
 * cached TMDB reconciliation. A stale target never hides the rest of a feed.
 */
@Service
public class ReviewMetadataService {
    static final int MAX_REMOTE_RECONCILIATION = 20;

    private final WatchedItemRepository watchedRepository;
    private final RatingRepository ratingRepository;
    private final FavoriteItemRepository favoriteRepository;
    private final WatchlistItemRepository watchlistRepository;
    private final MediaSnapshotService snapshotService;

    public ReviewMetadataService(WatchedItemRepository watchedRepository,
                                 RatingRepository ratingRepository,
                                 FavoriteItemRepository favoriteRepository,
                                 WatchlistItemRepository watchlistRepository,
                                 MediaSnapshotService snapshotService) {
        this.watchedRepository = watchedRepository;
        this.ratingRepository = ratingRepository;
        this.favoriteRepository = favoriteRepository;
        this.watchlistRepository = watchlistRepository;
        this.snapshotService = snapshotService;
    }

    @Transactional(readOnly = true)
    public Map<Review, MediaSnapshotDto> snapshots(Collection<Review> reviews) {
        List<Review> rows = reviews == null ? List.of() : reviews.stream().filter(r -> r != null).toList();
        Map<Review, MediaSnapshotDto> result = new IdentityHashMap<>();
        for (Review review : rows) {
            result.put(review, copy(review.toSnapshot()));
        }

        List<Review> incomplete = rows.stream().filter(Review::hasIncompleteSnapshot).toList();
        if (incomplete.isEmpty()) return result;

        Map<OwnerTarget, MediaSnapshotDto> local = localSnapshots(incomplete);
        for (Review review : incomplete) {
            OwnerTarget key = OwnerTarget.from(review);
            if (key != null) {
                mergeMissing(result.get(review), local.get(key));
            }
        }

        int attempts = 0;
        for (Review review : incomplete) {
            MediaSnapshotDto current = result.get(review);
            if (!blank(current.getTitle()) || attempts >= MAX_REMOTE_RECONCILIATION) continue;
            attempts++;
            try {
                mergeMissing(current, snapshotService.resolve(review.getItemType(), review.getTmdbId(),
                        review.getSeasonNumber(), review.getEpisodeNumber()));
            } catch (RuntimeException ignored) {
                // Unknown legacy metadata remains nullable; other cards still render.
            }
        }
        return result;
    }

    /** Current caller's likes for an exact full target, fetched with one user-scoped query. */
    @Transactional(readOnly = true)
    public Set<MediaTarget> likedTargets(Long userId, Collection<Review> reviews) {
        if (userId == null || reviews == null || reviews.isEmpty()) return Set.of();
        Set<Long> tmdbIds = new LinkedHashSet<>();
        for (Review review : reviews) {
            if (review != null && review.getTmdbId() != null) tmdbIds.add(review.getTmdbId());
        }
        if (tmdbIds.isEmpty()) return Set.of();

        Set<MediaTarget> liked = new LinkedHashSet<>();
        for (FavoriteItem item : safeRows(favoriteRepository.findByUserIdAndTmdbIdInOrderByIdAsc(userId, tmdbIds))) {
            if (item == null || item.getItemType() == null || item.getTmdbId() == null) continue;
            liked.add(new MediaTarget(item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber()));
        }
        return liked;
    }

    private Map<OwnerTarget, MediaSnapshotDto> localSnapshots(List<Review> reviews) {
        Set<Long> userIds = new LinkedHashSet<>();
        Set<Long> tmdbIds = new LinkedHashSet<>();
        for (Review review : reviews) {
            OwnerTarget key = OwnerTarget.from(review);
            if (key != null) {
                userIds.add(key.userId());
                tmdbIds.add(key.tmdbId());
            }
        }
        Map<OwnerTarget, MediaSnapshotDto> snapshots = new HashMap<>();
        if (userIds.isEmpty() || tmdbIds.isEmpty()) return snapshots;

        // Source priority and id-descending order are deterministic. mergeMissing
        // ensures a higher-priority source is never overwritten by a later one.
        for (WatchedItem item : safeRows(watchedRepository.findByUserIdInAndTmdbIdInOrderByIdDesc(userIds, tmdbIds))) {
            if (item == null) continue;
            mergeLocal(snapshots, OwnerTarget.from(item.getUser(), item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber()),
                    new MediaSnapshotDto(item.getTitle(), item.getSubtitle(), item.getPosterUrl(),
                            date(item.getReleaseDate()), item.getVoteAverage()));
        }
        for (Rating item : safeRows(ratingRepository.findByUserIdInAndTmdbIdInOrderByIdDesc(userIds, tmdbIds))) {
            if (item == null) continue;
            mergeLocal(snapshots, OwnerTarget.from(item.getUser(), item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber()),
                    new MediaSnapshotDto(item.getTitle(), item.getSubtitle(), item.getPosterUrl(),
                            date(item.getReleaseDate()), item.getVoteAverage()));
        }
        for (FavoriteItem item : safeRows(favoriteRepository.findByUserIdInAndTmdbIdInOrderByIdDesc(userIds, tmdbIds))) {
            if (item == null) continue;
            mergeLocal(snapshots, OwnerTarget.from(item.getUser(), item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber()),
                    new MediaSnapshotDto(item.getTitle(), item.getSubtitle(), item.getPosterUrl(),
                            date(item.getReleaseDate()), item.getVoteAverage()));
        }
        for (WatchlistItem item : safeRows(watchlistRepository.findByUserIdInAndTmdbIdInOrderByIdDesc(userIds, tmdbIds))) {
            if (item == null) continue;
            mergeLocal(snapshots, OwnerTarget.from(item.getUser(), item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber()),
                    new MediaSnapshotDto(item.getTitle(), item.getSubtitle(), item.getPosterUrl(),
                            date(item.getReleaseDate()), item.getVoteAverage()));
        }
        return snapshots;
    }

    private static void mergeLocal(Map<OwnerTarget, MediaSnapshotDto> snapshots, OwnerTarget key,
                                   MediaSnapshotDto source) {
        if (key == null) return;
        mergeMissing(snapshots.computeIfAbsent(key, ignored -> new MediaSnapshotDto()), source);
    }

    private static void mergeMissing(MediaSnapshotDto target, MediaSnapshotDto source) {
        if (target == null || source == null) return;
        if (blank(target.getTitle()) && !blank(source.getTitle())) target.setTitle(source.getTitle());
        if (target.getSubtitle() == null) target.setSubtitle(source.getSubtitle());
        if (target.getPosterUrl() == null) target.setPosterUrl(source.getPosterUrl());
        if (target.getReleaseDate() == null) target.setReleaseDate(source.getReleaseDate());
        if (target.getRating() == null) target.setRating(source.getRating());
    }

    private static MediaSnapshotDto copy(MediaSnapshotDto source) {
        if (source == null) return new MediaSnapshotDto();
        return new MediaSnapshotDto(source.getTitle(), source.getSubtitle(), source.getPosterUrl(),
                source.getReleaseDate(), source.getRating());
    }

    private static String date(java.time.LocalDate value) {
        return value == null ? null : value.toString();
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private static <T> List<T> safeRows(List<T> rows) {
        return rows == null ? List.of() : rows;
    }

    private record OwnerTarget(Long userId, MediaItemType itemType, Long tmdbId,
                               Integer seasonNumber, Integer episodeNumber) {
        private static OwnerTarget from(Review review) {
            return from(review.getUser(), review.getItemType(), review.getTmdbId(),
                    review.getSeasonNumber(), review.getEpisodeNumber());
        }

        private static OwnerTarget from(mk.ukim.finki.wp.kino.user.entity.User user,
                                        MediaItemType type, Long tmdbId,
                                        Integer seasonNumber, Integer episodeNumber) {
            if (user == null || user.getId() == null || type == null || tmdbId == null) return null;
            return new OwnerTarget(user.getId(), type, tmdbId, seasonNumber, episodeNumber);
        }
    }
}
