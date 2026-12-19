package mk.ukim.finki.wp.kino.dto.tmdb.details.misc;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class TmdbCrewDto {
    private Long id;
    private String name;
    private String job;
    private String department;
    @JsonProperty("profile_path")
    private String profilePath;
    /** Aggregate TV credits use jobs instead of the single movie-credit job. */
    private List<TmdbCrewJobDto> jobs;
}
