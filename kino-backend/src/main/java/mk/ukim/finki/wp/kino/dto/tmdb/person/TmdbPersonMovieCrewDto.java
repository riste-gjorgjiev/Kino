package mk.ukim.finki.wp.kino.dto.tmdb.person;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class TmdbPersonMovieCrewDto {
    private Long id;
    private String title;
    @JsonProperty("poster_path")
    private String posterPath;
    @JsonProperty("release_date")
    private String releaseDate;
    @JsonProperty("vote_average")
    private Double voteAverage;
    private Double popularity;
    @JsonProperty("credit_id")
    private String creditId;
    private String department;
    private String job;
}
