package mk.ukim.finki.wp.kino.watched.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;

import java.util.List;

public record WatchedCheckRequest(
        @NotNull(message = "must not be null") MediaItemType mediaType,
        @NotEmpty(message = "must not be empty")
        @Size(max = 500, message = "must contain at most 500 TMDB ids")
        List<@NotNull(message = "must not be null") @Positive(message = "must be positive") Long> tmdbIds
) {
}
