package mk.ukim.finki.wp.kino.dto.tmdb.details.misc;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class TmdbCastDto {
    private Long id;
    private String name;
    private String character;
    @JsonProperty("profile_path")
    private String profilePath;
    /** Aggregate TV credits use roles instead of the single movie/TV-credit character. */
    private List<TmdbCastRoleDto> roles;
}
