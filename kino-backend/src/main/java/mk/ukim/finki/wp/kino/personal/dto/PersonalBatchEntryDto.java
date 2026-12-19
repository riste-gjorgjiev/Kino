package mk.ukim.finki.wp.kino.personal.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;

/** Authoritative state and row IDs for one normalized target. */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record PersonalBatchEntryDto(
        MediaTargetDto target,
        PersonalStateDto personal,
        Long watchlistItemId,
        Long favoriteItemId,
        Long ratingId
) {
}
