package mk.ukim.finki.wp.kino.reviews.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;

import java.time.LocalDate;

/**
 * Create/update one review-log entry. The score is optional; {@code watchedOn} may be
 * left out on create (defaults to today) and is changeable on edit.
 */
public record SaveReviewRequest(
        @NotNull(message = "must not be null")
        MediaItemType mediaType,

        @NotNull(message = "must not be null")
        @Positive(message = "must be positive")
        Long tmdbId,

        @Min(value = 0, message = "must be at least 0")
        Integer seasonNumber,

        @Min(value = 1, message = "must be at least 1")
        Integer episodeNumber,

        @NotBlank(message = "must not be blank")
        @Size(max = 5000, message = "must be at most 5000 characters")
        String body,

        @Min(value = 1, message = "must be between 1 and 10")
        @Max(value = 10, message = "must be between 1 and 10")
        Integer score,

        /** The date the title was watched; defaults to today when omitted. */
        LocalDate watchedOn,

        boolean rewatch
) {}
