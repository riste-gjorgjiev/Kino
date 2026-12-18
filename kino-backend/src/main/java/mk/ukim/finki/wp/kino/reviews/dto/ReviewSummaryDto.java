package mk.ukim.finki.wp.kino.reviews.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Aggregate shown above a title's reviews. */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class ReviewSummaryDto {
    private long count;
    /** Average of the scored entries, 1–10, or null when none has a score. */
    private Double averageScore;
}
