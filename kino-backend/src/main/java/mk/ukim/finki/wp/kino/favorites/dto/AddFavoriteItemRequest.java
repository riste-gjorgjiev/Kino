package mk.ukim.finki.wp.kino.favorites.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;

/**
 * Favorite request; the same shape as the watchlist save request so the two stay
 * interchangeable. An episode's {@code tmdbId} is the parent show id.
 */
public record AddFavoriteItemRequest(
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
