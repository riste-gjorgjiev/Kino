package mk.ukim.finki.wp.kino.watchlist.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;

/**
 * Save request. Movies and TV shows need only {@code mediaType} + {@code tmdbId};
 * an episode additionally needs its season and episode numbers, and its
 * {@code tmdbId} is the parent show's id.
 */
public record AddWatchlistItemRequest(
        @NotNull(message = "must not be null")
        MediaItemType mediaType,

        @NotNull(message = "must not be null")
        @Positive(message = "must be positive")
        Long tmdbId,

        @Min(value = 0, message = "must be at least 0")
        Integer seasonNumber,

        @Min(value = 1, message = "must be at least 1")
        Integer episodeNumber
) {}
