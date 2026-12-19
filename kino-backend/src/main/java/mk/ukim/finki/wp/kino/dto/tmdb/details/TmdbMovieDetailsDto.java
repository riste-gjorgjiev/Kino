package mk.ukim.finki.wp.kino.dto.tmdb.details;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbProductionCountryDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbSpokenLanguageDto;

import java.util.List;

@Getter
@Setter
public class TmdbMovieDetailsDto {
    private Long id;
    private String title;
    private String overview;
    private String tagline;
    @JsonProperty("poster_path")
    private String posterPath;
    @JsonProperty("backdrop_path")
    private String backdropPath;
    @JsonProperty("release_date")
    private String releaseDate;
    @JsonProperty("vote_average")
    private Double voteAverage;
    private Integer runtime;
    private String status;
    @JsonProperty("original_language")
    private String originalLanguage;
    @JsonProperty("imdb_id")
    private String imdbId;
    private List<TmdbGenreDto> genres;
    @JsonProperty("spoken_languages")
    private List<TmdbSpokenLanguageDto> spokenLanguages;
    @JsonProperty("production_countries")
    private List<TmdbProductionCountryDto> productionCountries;
}
