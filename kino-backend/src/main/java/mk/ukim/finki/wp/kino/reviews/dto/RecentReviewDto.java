package mk.ukim.finki.wp.kino.reviews.dto;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;

import java.time.Instant;

/** Public, cross-user recent-review card.  Deliberately contains no owner or private-log fields. */
public record RecentReviewDto(
        Long id,
        MediaItemType itemType,
        MediaType mediaType,
        Long tmdbId,
        Long detailId,
        String title,
        String subtitle,
        String posterUrl,
        String releaseDate,
        String authorDisplayName,
        Integer score,
        Instant createdAt,
        Integer seasonNumber,
        Integer episodeNumber
) {
}
