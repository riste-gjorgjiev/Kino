package mk.ukim.finki.wp.kino.reviews.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;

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
    /** Optional 1–10 score, retained for write/read compatibility. */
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
    private ReviewEntryType entryType;

    /** Original constructor retained for existing callers and fixtures. */
    public ReviewDto(Long id, MediaItemType itemType, MediaType mediaType, Long tmdbId, Long authorId,
                     String authorDisplayName, String body, Integer score, LocalDate watchedOn, boolean rewatch,
                     Instant createdAt, Instant updatedAt, boolean mine, Long detailId,
                     Integer seasonNumber, Integer episodeNumber) {
        this(id, itemType, mediaType, tmdbId, authorId, authorDisplayName, body, score, watchedOn, rewatch,
                createdAt, updatedAt, mine, detailId, seasonNumber, episodeNumber, null);
    }

    /** Display-ready 0.5–5.0 stars; null when the review has no score. */
    public Double getRatingStars() {
        return score == null ? null : score / 2.0;
    }
}
