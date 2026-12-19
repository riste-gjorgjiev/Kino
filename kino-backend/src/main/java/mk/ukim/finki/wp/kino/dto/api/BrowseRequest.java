package mk.ukim.finki.wp.kino.dto.api;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.validation.ValidBrowseRequest;

/**
 * Query object for the public browse endpoints.  The legacy fields are kept
 * deliberately: old shared/bookmarked URLs are normalized onto the same
 * server-side discover query as the canonical fields.
 */
@Getter
@Setter
@NoArgsConstructor
@ValidBrowseRequest
public class BrowseRequest {

    @Pattern(regexp = "week|month|year|all_time", message = "must be week, month, year or all_time")
    private String popularWindow;

    @Min(value = 1000, message = "must be a four-digit year")
    @Max(value = 9999, message = "must be a four-digit year")
    private Integer year;

    @Min(value = 1000, message = "must be a four-digit decade")
    @Max(value = 9999, message = "must be a four-digit decade")
    private Integer decade;

    @Positive(message = "must be positive")
    private Long genreId;

    @DecimalMin(value = "0.0", message = "must be between 0 and 10")
    @DecimalMax(value = "10.0", message = "must be between 0 and 10")
    private Double minRating;

    @Pattern(regexp = "popularity\\.desc|vote_average\\.(asc|desc)|primary_release_date\\.(asc|desc)|first_air_date\\.(asc|desc)|title\\.(asc|desc)|name\\.(asc|desc)|rating|date|title|rating_desc", message = "unsupported sortBy value")
    private String sortBy;

    @Min(value = 1, message = "must be at least 1")
    @Max(value = 500, message = "must be at most 500")
    private int page = 1;

    /** S1 category bookmark compatibility. */
    @Pattern(regexp = "popular|trending|top-rated|upcoming|on-the-air", message = "unsupported category")
    private String category;

    @Min(value = 1000, message = "must be a four-digit year")
    @Max(value = 9999, message = "must be a four-digit year")
    private Integer yearFrom;

    @Min(value = 1000, message = "must be a four-digit year")
    @Max(value = 9999, message = "must be a four-digit year")
    private Integer yearTo;

    @Pattern(regexp = "(?i)(asc|desc)", message = "must be 'asc' or 'desc'")
    private String sortOrder;
}
