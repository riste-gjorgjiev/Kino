package mk.ukim.finki.wp.kino.dto.tmdb.details.misc;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class TmdbCreatorDto {
    private Long id;
    private String name;
    @JsonProperty("profile_path")
    private String profilePath;
}
