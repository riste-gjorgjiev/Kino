package mk.ukim.finki.wp.kino.ratings;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.ratings.dto.RatingSummaryDto;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Builds public community aggregates from local rows only; never calls TMDB or watched_items. */
@Service
public class RatingSummaryService {
    private final RatingRepository ratingRepository;
    private final ReviewRepository reviewRepository;
    private final FavoriteItemRepository favoriteRepository;

    public RatingSummaryService(RatingRepository ratingRepository,
                                ReviewRepository reviewRepository,
                                FavoriteItemRepository favoriteRepository) {
        this.ratingRepository = ratingRepository;
        this.reviewRepository = reviewRepository;
        this.favoriteRepository = favoriteRepository;
    }

    @Transactional(readOnly = true)
    public RatingSummaryDto summary(MediaItemType type, long tmdbId) {
        if (type != MediaItemType.MOVIE && type != MediaItemType.TV) {
            throw new BadRequestException("mediaType must be MOVIE or TV");
        }
        if (tmdbId <= 0) {
            throw new BadRequestException("tmdbId must be positive");
        }

        Map<Integer, Long> distribution = emptyDistribution();
        long totalRatings = 0;
        long weightedScore = 0;
        List<RatingRepository.ScoreCountView> scores = ratingRepository.findScoreCountsByTarget(type, tmdbId);
        if (scores != null) {
            for (RatingRepository.ScoreCountView row : scores) {
                if (row == null || row.getScore() == null || row.getScore() < 1 || row.getScore() > 10) {
                    continue;
                }
                long count = row.getCount() == null ? 0 : Math.max(row.getCount(), 0);
                distribution.put(row.getScore(), count);
                totalRatings += count;
                weightedScore += row.getScore() * count;
            }
        }

        Double averageStars = totalRatings == 0 ? null : BigDecimal.valueOf(weightedScore)
                .divide(BigDecimal.valueOf(totalRatings).multiply(BigDecimal.valueOf(2)),
                        1, RoundingMode.HALF_UP)
                .doubleValue();
        long totalWatches = reviewRepository.countDiaryByTarget(type, tmdbId);
        long totalLikes = favoriteRepository.countByTarget(type, tmdbId);
        return new RatingSummaryDto(averageStars, totalRatings, totalWatches, totalLikes, distribution);
    }

    private static Map<Integer, Long> emptyDistribution() {
        Map<Integer, Long> distribution = new LinkedHashMap<>();
        for (int score = 1; score <= 10; score++) {
            distribution.put(score, 0L);
        }
        return distribution;
    }
}
