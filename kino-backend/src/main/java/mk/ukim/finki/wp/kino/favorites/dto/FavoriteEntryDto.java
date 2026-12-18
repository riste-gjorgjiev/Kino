package mk.ukim.finki.wp.kino.favorites.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;

import java.time.Instant;

/** A favourited title as the frontend sees it (same shape as a watchlist row). */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class FavoriteEntryDto {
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
