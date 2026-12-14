package mk.ukim.finki.wp.kino.watchlist.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;

import java.time.Instant;

/**
 * A saved title as the frontend sees it. {@code detailId}/{@code seasonNumber}/
 * {@code episodeNumber} let the client build a link to the existing details or
 * season pages without new routes.
 */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class WatchlistEntryDto {
    private Long id;
    private MediaItemType itemType;
    private MediaType mediaType;
    private Long tmdbId;
    private String title;
    private String subtitle;
    private String posterUrl;
    private String releaseDate;
    private Double rating;
    private Instant addedAt;
    private Long detailId;
    private Integer seasonNumber;
    private Integer episodeNumber;
}
