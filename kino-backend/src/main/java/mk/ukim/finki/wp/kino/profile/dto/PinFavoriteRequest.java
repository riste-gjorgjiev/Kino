package mk.ukim.finki.wp.kino.profile.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record PinFavoriteRequest(
        @NotNull(message = "must not be null")
        @Positive(message = "must be positive")
        Long favoriteItemId
) {
}
