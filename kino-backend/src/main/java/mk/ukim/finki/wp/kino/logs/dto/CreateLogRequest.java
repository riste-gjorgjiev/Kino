package mk.ukim.finki.wp.kino.logs.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;

import java.time.LocalDate;

public record CreateLogRequest(
        @NotNull(message = "must not be null") MediaItemType mediaType,
        @NotNull(message = "must not be null") @Positive(message = "must be positive") Long tmdbId,
        @Min(value = 0, message = "must be at least 0") Integer seasonNumber,
        @Min(value = 1, message = "must be at least 1") Integer episodeNumber,
        LocalDate watchedOn,
        Boolean rewatch,
        @Min(value = 1, message = "must be between 1 and 10")
        @Max(value = 10, message = "must be between 1 and 10") Integer rating,
        Boolean clearRating,
        Boolean favorite,
        @Size(max = 5000, message = "must be at most 5000 characters") String reviewBody
) {}
