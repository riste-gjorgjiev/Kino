package mk.ukim.finki.wp.kino.dto.api;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Counts behind the private profile page: how much the caller has saved, liked,
 * scored and reviewed. One request instead of four.
 */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class ProfileSummaryDto {
    private long watchlistCount;
    private long favoriteCount;
    private long ratingCount;
    private long reviewCount;
    /** Average of the caller's own scores (1–10), or null when they have none. */
    private Double averageScore;
}
