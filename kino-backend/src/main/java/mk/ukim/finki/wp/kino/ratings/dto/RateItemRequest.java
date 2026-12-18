package mk.ukim.finki.wp.kino.ratings.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;

/**
 * Upsert request for a user's score on a title. The score uses TMDB's 1–10 scale.
 * An episode's {@code tmdbId} is the parent show id.
 */
public record RateItemRequest(
        @NotNull(message = "must not be null")
        MediaItemType mediaType,

        @NotNull(message = "must not be null")
        @Positive(message = "must be positive")
        Long tmdbId,

        @Min(value = 0, message = "must be at least 0")
        Integer seasonNumber,

        @Min(value = 1, message = "must be at least 1")
        Integer episodeNumber,

        @NotNull(message = "must not be null")
        @Min(value = 1, message = "must be between 1 and 10")
        @Max(value = 10, message = "must be between 1 and 10")
        Integer score
) {}
