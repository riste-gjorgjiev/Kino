package mk.ukim.finki.wp.kino.dto.tmdb.details.misc;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;

/** One job in TMDB TV aggregate_credits. */
@Getter
@Setter
public class TmdbCrewJobDto {
    private String job;
    @JsonProperty("episode_count")
    private Integer episodeCount;
}
