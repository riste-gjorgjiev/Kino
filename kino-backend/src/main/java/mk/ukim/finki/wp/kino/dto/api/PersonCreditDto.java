package mk.ukim.finki.wp.kino.dto.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
@JsonInclude(JsonInclude.Include.ALWAYS)
public class PersonCreditDto {
    private Long id;
    private MediaType mediaType;
    private String title;
    private String posterUrl;
    private Double rating;
    private String date;
    private String character;
    private Double popularity;
    private List<PersonCreditRoleDto> roles = List.of();

    public PersonCreditDto() {}

    /** Retained for callers compiled against the original cast-only contract. */
    public PersonCreditDto(Long id, MediaType mediaType, String title, String posterUrl,
                           Double rating, String date, String character) {
        this(id, mediaType, title, posterUrl, rating, date, character, null, List.of());
    }

    public PersonCreditDto(Long id, MediaType mediaType, String title, String posterUrl,
                           Double rating, String date, String character, Double popularity,
                           List<PersonCreditRoleDto> roles) {
        this.id = id;
        this.mediaType = mediaType;
        this.title = title;
        this.posterUrl = posterUrl;
        this.rating = rating;
        this.date = date;
        this.popularity = popularity;
        setRoles(roles);
        String firstCastCharacter = firstCastCharacter(this.roles);
        this.character = firstCastCharacter != null ? firstCastCharacter : character;
    }

    public List<PersonCreditRoleDto> getRoles() {
        return roles == null ? List.of() : roles;
    }

    public void setRoles(List<PersonCreditRoleDto> roles) {
        this.roles = roles == null ? List.of() : roles;
    }

    private static String firstCastCharacter(List<PersonCreditRoleDto> roles) {
        if (roles == null) return null;
        return roles.stream()
                .filter(role -> role != null && PersonCreditRoleDto.CAST.equals(role.getType()))
                .map(PersonCreditRoleDto::getCharacter)
                .filter(character -> character != null && !character.isBlank())
                .findFirst()
                .orElse(null);
    }
}
