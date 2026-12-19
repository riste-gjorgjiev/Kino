package mk.ukim.finki.wp.kino.dto.api;

import java.util.List;

/** Crew members for one role; group list order is part of the details API contract. */
public record CrewGroupDto(String role, List<CrewDto> members) {
    public CrewGroupDto {
        members = members == null ? List.of() : List.copyOf(members);
    }
}
