package mk.ukim.finki.wp.kino.dto.api;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.media.MediaTarget;

public record MediaTargetDto(
        @NotNull(message = "must not be null") MediaItemType mediaType,
        @NotNull(message = "must not be null")
        @Positive(message = "must be positive") Long tmdbId,
        @Min(value = 0, message = "must be at least 0") Integer seasonNumber,
        @Min(value = 1, message = "must be at least 1") Integer episodeNumber
) {
    public static MediaTargetDto from(MediaTarget target) {
        return new MediaTargetDto(target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
    }
}
