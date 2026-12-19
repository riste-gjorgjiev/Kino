package mk.ukim.finki.wp.kino.dto.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.profile.dto.PinnedFavoriteDto;

import java.util.List;
import java.util.Map;

/** Canonical private profile counts, current-rating aggregates, and four pin slots. */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@JsonInclude(JsonInclude.Include.ALWAYS)
public class ProfileSummaryDto {
    private long watchlistCount;
    private long likesCount;
    private long ratingsCount;
    private long reviewsCount;
    private long watchedCount;
    private long watchedThisYearCount;
    /** Average of current 1–10 ratings divided by two, rounded to one decimal. */
    private Double averageStars;
    /** Every current-rating bucket from 1 through 10, including zeroes. */
    private Map<Integer, Long> ratingDistribution;
    /** Exactly four entries, including empty slots. */
    private List<PinnedFavoriteDto> pinnedFavorites;
}
