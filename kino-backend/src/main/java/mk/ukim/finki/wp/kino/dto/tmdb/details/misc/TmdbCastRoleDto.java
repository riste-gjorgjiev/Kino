package mk.ukim.finki.wp.kino.dto.tmdb.details.misc;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;

/** One role in TMDB TV aggregate_credits. */
@Getter
@Setter
public class TmdbCastRoleDto {
    private String character;
    @JsonProperty("episode_count")
    private Integer episodeCount;
}
