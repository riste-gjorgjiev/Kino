package mk.ukim.finki.wp.kino.personal.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;

import java.util.List;

public record PersonalBatchRequest(
        @NotEmpty(message = "must not be empty")
        @Size(max = 50, message = "must contain at most 50 targets")
        List<@NotNull(message = "must not be null") @Valid MediaTargetDto> targets
) {
}
