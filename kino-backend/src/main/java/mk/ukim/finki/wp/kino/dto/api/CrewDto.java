package mk.ukim.finki.wp.kino.dto.api;

/** One structured crew member with the person id needed for /person/{id} links. */
public record CrewDto(
        Long id,
        String name,
        String job,
        String department,
        String profileUrl
) {
}
