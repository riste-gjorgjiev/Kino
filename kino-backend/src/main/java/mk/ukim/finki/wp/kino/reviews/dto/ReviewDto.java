package mk.ukim.finki.wp.kino.reviews.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;

import java.time.Instant;
import java.time.LocalDate;

/** One review-log entry as the frontend sees it. */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class ReviewDto {
    private Long id;
    private MediaItemType itemType;
    private MediaType mediaType;
    private Long tmdbId;
    private Long authorId;
    private String authorDisplayName;
    private String body;
    /** Optional 1–10 score. */
    private Integer score;
    private LocalDate watchedOn;
    private boolean rewatch;
    private Instant createdAt;
    private Instant updatedAt;
    /** True when the caller wrote this entry (drives edit/delete). */
    private boolean mine;
    private Long detailId;
    private Integer seasonNumber;
    private Integer episodeNumber;
}
