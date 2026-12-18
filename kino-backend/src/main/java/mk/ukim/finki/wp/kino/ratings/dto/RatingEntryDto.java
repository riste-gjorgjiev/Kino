package mk.ukim.finki.wp.kino.ratings.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;

import java.time.Instant;

/** A rated title as the frontend sees it. */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class RatingEntryDto {
    private Long id;
    private MediaItemType itemType;
    private MediaType mediaType;
    private Long tmdbId;
    private String title;
    private String subtitle;
    private String posterUrl;
    private String releaseDate;
    private Double rating;
    /** The user's own score, 1–10. */
    private Integer score;
    private Instant ratedAt;
    private Long detailId;
    private Integer seasonNumber;
    private Integer episodeNumber;
}
