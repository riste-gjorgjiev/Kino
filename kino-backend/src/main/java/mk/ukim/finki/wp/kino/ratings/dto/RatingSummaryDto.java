package mk.ukim.finki.wp.kino.ratings.dto;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** Public, exact-target community activity. Rating buckets use the stored 1–10 scale. */
public record RatingSummaryDto(
        Double averageStars,
        long totalRatings,
        long totalWatches,
        long totalLikes,
        Map<Integer, Long> distribution
) {
    public RatingSummaryDto {
        distribution = Collections.unmodifiableMap(new LinkedHashMap<>(distribution));
    }

    public static RatingSummaryDto empty() {
        Map<Integer, Long> distribution = new LinkedHashMap<>();
        for (int score = 1; score <= 10; score++) {
            distribution.put(score, 0L);
        }
        return new RatingSummaryDto(null, 0, 0, 0, distribution);
    }
}
