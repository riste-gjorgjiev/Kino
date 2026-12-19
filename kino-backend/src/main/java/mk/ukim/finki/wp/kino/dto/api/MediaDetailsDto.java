package mk.ukim.finki.wp.kino.dto.api;

import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class MediaDetailsDto {
    private Long id;
    private MediaType mediaType;
    private String title;
    private String tagline;
    private String overview;
    private String posterUrl;
    private String backdropUrl;
    private Double rating;
    private String date;
    private List<String> genres;
    /** Movie runtime or representative TV episode runtime, in minutes. */
    private Integer runtimeMinutes;
    private String status;
    private String originalLanguage;
    private List<String> spokenLanguages;
    private List<String> productionCountries;
    private String imdbId;
    private String creator;
    private List<CastDto> cast;
    private List<String> directors;
    /** Ordered groups: Director, Writer, Creator, Cinematography, Composer. */
    private List<CrewGroupDto> crew;
    private List<VideoDto> videos;
    private List<KeywordDto> keywords;
    private List<MediaCardDto> recommendations;
    /** The viewer's own state (null for anonymous callers). */
    private PersonalStateDto personal;
}
