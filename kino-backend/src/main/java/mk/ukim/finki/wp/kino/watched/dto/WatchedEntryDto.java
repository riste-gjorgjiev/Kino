package mk.ukim.finki.wp.kino.watched.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;

import java.time.Instant;
import java.time.LocalDate;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class WatchedEntryDto {
    private Long id;
    private MediaItemType itemType;
    private MediaType mediaType;
    private Long tmdbId;
    private Long detailId;
    private String title;
    private String subtitle;
    private String posterUrl;
    private String releaseDate;
    /** TMDB vote average; the caller's own score is in personal.rating. */
    private Double rating;
    private LocalDate watchedOn;
    private Instant watchedAt;
    private Integer seasonNumber;
    private Integer episodeNumber;
    private PersonalStateDto personal;
    /** True only for an exact-target textual REVIEW by the caller, never a WATCH/log count. */
    private boolean hasReview;

    /** Original constructor retained for existing callers and fixtures. */
    public WatchedEntryDto(Long id, MediaItemType itemType, MediaType mediaType, Long tmdbId, Long detailId,
                           String title, String subtitle, String posterUrl, String releaseDate, Double rating,
                           LocalDate watchedOn, Instant watchedAt, Integer seasonNumber, Integer episodeNumber,
                           PersonalStateDto personal) {
        this(id, itemType, mediaType, tmdbId, detailId, title, subtitle, posterUrl, releaseDate, rating,
                watchedOn, watchedAt, seasonNumber, episodeNumber, personal, false);
    }
}
