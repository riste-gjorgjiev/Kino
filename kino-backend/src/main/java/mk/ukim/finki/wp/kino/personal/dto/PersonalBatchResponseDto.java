package mk.ukim.finki.wp.kino.personal.dto;

import java.util.List;

public record PersonalBatchResponseDto(List<PersonalBatchEntryDto> items) {
    public PersonalBatchResponseDto {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
