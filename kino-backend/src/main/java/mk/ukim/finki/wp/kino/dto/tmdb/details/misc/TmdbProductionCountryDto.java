package mk.ukim.finki.wp.kino.dto.tmdb.details.misc;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class TmdbProductionCountryDto {
    private String name;
    @JsonProperty("iso_3166_1")
    private String isoCode;
}
