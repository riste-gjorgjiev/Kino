package mk.ukim.finki.wp.kino.reviews.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/** One page of a title's reviews plus its aggregate. */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class ReviewPageDto {
    private int page;
    private int totalPages;
    private int totalResults;
    private List<ReviewDto> items;
    private ReviewSummaryDto summary;
}
