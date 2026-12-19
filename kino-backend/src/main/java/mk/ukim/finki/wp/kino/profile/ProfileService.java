package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.ProfileSummaryDto;
import mk.ukim.finki.wp.kino.profile.dto.PinnedFavoriteDto;
import mk.ukim.finki.wp.kino.user.entity.ProfilePinnedFavorite;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.ProfilePinnedFavoriteRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** The caller's own activity counts, current-rating aggregates, and profile pins. */
@Service
public class ProfileService {
    private final WatchlistItemRepository watchlist;
    private final FavoriteItemRepository favorites;
    private final RatingRepository ratings;
    private final ReviewRepository reviews;
    private final WatchedItemRepository watched;
    private final ProfilePinnedFavoriteRepository pins;
    private final Clock clock;

    /** Original isolated-test constructor; new aggregate sources default to empty. */
    public ProfileService(WatchlistItemRepository watchlist,
                          FavoriteItemRepository favorites,
                          RatingRepository ratings,
                          ReviewRepository reviews) {
        this(watchlist, favorites, ratings, reviews, null, null, Clock.systemUTC());
    }

    @Autowired
    public ProfileService(WatchlistItemRepository watchlist,
                          FavoriteItemRepository favorites,
                          RatingRepository ratings,
                          ReviewRepository reviews,
                          WatchedItemRepository watched,
                          ProfilePinnedFavoriteRepository pins,
                          Clock clock) {
        this.watchlist = watchlist;
        this.favorites = favorites;
        this.ratings = ratings;
        this.reviews = reviews;
        this.watched = watched;
        this.pins = pins;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ProfileSummaryDto summary(Long userId) {
        long ratingsCount = ratings.countByUserId(userId);
        Double rawAverage = ratings.averageScoreForUser(userId);
        Double averageStars = rawAverage == null ? null : BigDecimal.valueOf(rawAverage)
                .divide(BigDecimal.valueOf(2), 1, RoundingMode.HALF_UP)
                .doubleValue();

        return new ProfileSummaryDto(
                watchlist.countByUserId(userId),
                favorites.countByUserId(userId),
                ratingsCount,
                reviews.countByUserId(userId),
                watched == null ? 0 : watched.countByUserId(userId),
                watchedThisYearCount(userId),
                averageStars,
                ratingDistribution(userId),
                pinnedFavorites(userId));
    }

    private long watchedThisYearCount(Long userId) {
        int year = LocalDate.now(clock).getYear();
        LocalDate start = LocalDate.of(year, 1, 1);
        LocalDate end = start.plusYears(1);
        Set<TargetKey> targets = new HashSet<>();
        if (watched != null) {
            List<WatchedItem> markers = watched.findByUserIdAndLastWatchedOnRange(userId, start, end);
            if (markers != null) {
                for (WatchedItem item : markers) {
                    if (item != null) targets.add(TargetKey.from(item.getItemType(), item.getTmdbId(),
                            item.getSeasonNumber(), item.getEpisodeNumber()));
                }
            }
        }
        List<Review> diary = reviews.findDiaryByUserIdAndWatchedOnRange(userId, start, end);
        if (diary != null) {
            for (Review review : diary) {
                if (review != null) targets.add(TargetKey.from(review.getItemType(), review.getTmdbId(),
                        review.getSeasonNumber(), review.getEpisodeNumber()));
            }
        }
        return targets.size();
    }

    private Map<Integer, Long> ratingDistribution(Long userId) {
        Map<Integer, Long> distribution = new LinkedHashMap<>();
        for (int score = 1; score <= 10; score++) distribution.put(score, 0L);
        List<RatingRepository.ScoreCountView> rows = ratings.findScoreCountsByUser(userId);
        if (rows != null) {
            for (RatingRepository.ScoreCountView row : rows) {
                if (row == null || row.getScore() == null || row.getScore() < 1 || row.getScore() > 10) continue;
                distribution.put(row.getScore(), row.getCount() == null ? 0L : row.getCount());
            }
        }
        return distribution;
    }

    private List<PinnedFavoriteDto> pinnedFavorites(Long userId) {
        Map<Integer, PinnedFavoriteDto> bySlot = new HashMap<>();
        if (pins != null) {
            List<ProfilePinnedFavorite> rows = pins.findByUserIdOrderBySlotPositionAsc(userId);
            if (rows != null) {
                for (ProfilePinnedFavorite pin : rows) {
                    if (pin != null && pin.getSlotPosition() != null) {
                        bySlot.put(pin.getSlotPosition(), PinnedFavoriteMapper.toDto(pin));
                    }
                }
            }
        }
        List<PinnedFavoriteDto> result = new ArrayList<>(4);
        for (int slot = 1; slot <= 4; slot++) {
            result.add(bySlot.getOrDefault(slot, PinnedFavoriteDto.empty(slot)));
        }
        return List.copyOf(result);
    }

    private record TargetKey(MediaItemType itemType, Long tmdbId,
                             Integer seasonNumber, Integer episodeNumber) {
        private static TargetKey from(MediaItemType type, Long tmdbId, Integer season, Integer episode) {
            return new TargetKey(type, tmdbId, season, episode);
        }
    }
}
