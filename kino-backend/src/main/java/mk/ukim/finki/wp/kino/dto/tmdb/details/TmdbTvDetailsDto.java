package mk.ukim.finki.wp.kino.dto.tmdb.details;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreatorDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbExternalIdsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbProductionCountryDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbSeasonDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbSpokenLanguageDto;

import java.util.List;

@Getter
@Setter
public class TmdbTvDetailsDto {
    private Long id;
    private String name;
    private String overview;
    private String tagline;
    @JsonProperty("poster_path")
    private String posterPath;
    @JsonProperty("backdrop_path")
    private String backdropPath;
    @JsonProperty("first_air_date")
    private String firstAirDate;
    @JsonProperty("vote_average")
    private Double voteAverage;
    @JsonProperty("episode_run_time")
    private List<Integer> episodeRunTime;
    @JsonProperty("original_language")
    private String originalLanguage;
    private String status;
    private List<TmdbGenreDto> genres;
    @JsonProperty("created_by")
    private List<TmdbCreatorDto> createdBy;
    @JsonProperty("external_ids")
    private TmdbExternalIdsDto externalIds;
    @JsonProperty("spoken_languages")
    private List<TmdbSpokenLanguageDto> spokenLanguages;
    @JsonProperty("production_countries")
    private List<TmdbProductionCountryDto> productionCountries;
    @JsonProperty("number_of_seasons")
    private Integer numberOfSeasons;
    @JsonProperty("number_of_episodes")
    private Integer numberOfEpisodes;
    private List<TmdbSeasonDto> seasons;
}
