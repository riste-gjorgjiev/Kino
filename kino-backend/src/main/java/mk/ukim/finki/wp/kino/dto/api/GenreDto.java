package mk.ukim.finki.wp.kino.dto.api;

import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Public genre representation; internal TMDB DTOs never cross the API boundary. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode
public class GenreDto {
    private Long id;
    private String name;

    /* Record-style accessors keep the small DTO convenient for newer callers. */
    public Long id() {
        return id;
    }

    public String name() {
        return name;
    }
}
