package mk.ukim.finki.wp.kino.media;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.user.entity.*;
import mk.ukim.finki.wp.kino.user.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

/** Shared target-aware writes used by watched, ratings, reviews, and unified logs. */
@Service
public class UserMediaWriteService {
    private final WatchedItemRepository watchedRepository;
    private final WatchlistItemRepository watchlistRepository;
    private final RatingRepository ratingRepository;
    private final FavoriteItemRepository favoriteRepository;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private ProfilePinnedFavoriteRepository pinRepository;

    public UserMediaWriteService(WatchedItemRepository watchedRepository,
                                 WatchlistItemRepository watchlistRepository,
                                 RatingRepository ratingRepository,
                                 FavoriteItemRepository favoriteRepository,
                                 UserRepository userRepository) {
        this.watchedRepository = watchedRepository;
        this.watchlistRepository = watchlistRepository;
        this.ratingRepository = ratingRepository;
        this.favoriteRepository = favoriteRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public MarkResult markWatched(Long userId, MediaTarget target, MediaSnapshotDto snapshot,
                                  LocalDate watchedOn, boolean removeFromWatchlist, boolean advanceDate) {
        WatchedItem item = watchedRepository
                .findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                        userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber())
                .orElse(null);
        boolean created = item == null;
        if (created) {
            item = new WatchedItem();
            item.setUser(userRepository.getReferenceById(userId));
            applyTarget(item, target);
            item.setLastWatchedOn(watchedOn);
            item.setCreatedAt(java.time.Instant.now());
        }
        item.applySnapshot(snapshot);
        if (advanceDate && watchedOn != null
                && (item.getLastWatchedOn() == null || watchedOn.isAfter(item.getLastWatchedOn()))) {
            item.setLastWatchedOn(watchedOn);
        }
        item.setUpdatedAt(java.time.Instant.now());
        WatchedItem saved = watchedRepository.saveAndFlush(item);

        boolean removed = false;
        if (removeFromWatchlist) {
            removed = watchlistRepository.deleteByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                    userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber()) > 0;
        }
        return new MarkResult(saved, created, removed);
    }

    /** Upserts only the current rating; callers decide whether it also implies watched. */
    @Transactional
    public Rating upsertRating(Long userId, MediaTarget target, int score, MediaSnapshotDto snapshot) {
        Rating rating = ratingRepository
                .findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                        userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber())
                .orElse(null);
        boolean created = rating == null;
        if (created) {
            rating = new Rating();
            rating.setUser(userRepository.getReferenceById(userId));
            rating.setItemType(target.type());
            rating.setTmdbId(target.tmdbId());
            rating.setParentTmdbId(target.parentTmdbId());
            rating.setSeasonNumber(target.seasonNumber());
            rating.setEpisodeNumber(target.episodeNumber());
        }
        rating.setScore(score);
        rating.applySnapshot(snapshot);
        return created ? ratingRepository.saveAndFlush(rating) : ratingRepository.save(rating);
    }

    @Transactional
    public void clearRating(Long userId, MediaTarget target) {
        ratingRepository.deleteByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
    }

    /** true upserts, false removes if present, null is rejected by the caller. */
    @Transactional
    public FavoriteItem setFavorite(Long userId, MediaTarget target, boolean favorite,
                                    MediaSnapshotDto snapshot) {
        if (!favorite) {
            if (pinRepository != null) {
                pinRepository.deleteByUserIdAndItemTypeAndTmdbId(
                        userId, target.type(), target.tmdbId());
            }
            favoriteRepository.deleteByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                    userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
            return null;
        }
        FavoriteItem item = favoriteRepository
                .findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                        userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber())
                .orElse(null);
        boolean created = item == null;
        if (created) {
            item = new FavoriteItem();
            item.setUser(userRepository.getReferenceById(userId));
            item.setItemType(target.type());
            item.setTmdbId(target.tmdbId());
            item.setParentTmdbId(target.parentTmdbId());
            item.setSeasonNumber(target.seasonNumber());
            item.setEpisodeNumber(target.episodeNumber());
        }
        item.applySnapshot(snapshot);
        return created ? favoriteRepository.saveAndFlush(item) : favoriteRepository.save(item);
    }

    private static void applyTarget(WatchedItem item, MediaTarget target) {
        item.setItemType(target.type());
        item.setTmdbId(target.tmdbId());
        item.setParentTmdbId(target.parentTmdbId());
        item.setSeasonNumber(target.seasonNumber());
        item.setEpisodeNumber(target.episodeNumber());
    }

    public record MarkResult(WatchedItem item, boolean created, boolean removedFromWatchlist) {}
}
