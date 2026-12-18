package mk.ukim.finki.wp.kino.home.dto;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;

import java.time.Instant;

/** One unique media target in the caller's rating/review activity. */
public record HomeActivityDto(
        MediaItemType itemType,
        MediaType mediaType,
        Long tmdbId,
        Long detailId,
        String title,
        String subtitle,
        String posterUrl,
        String releaseDate,
        HomeActivityType activityType,
        Instant activityAt,
        Integer score,
        Integer seasonNumber,
        Integer episodeNumber
) {}
