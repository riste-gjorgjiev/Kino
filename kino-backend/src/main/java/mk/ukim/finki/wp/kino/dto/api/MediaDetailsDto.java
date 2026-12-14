package mk.ukim.finki.wp.kino.dto.api;

import lombok.Getter;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;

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
    private Integer runtimeMinutes;
    private String status;
    private String originalLanguage;
    private String creator;
    private List<CastDto> cast;
    private List<String> directors;
    private List<VideoDto> videos;
    private List<KeywordDto> keywords;
    private List<MediaCardDto> recommendations;
    /** The viewer's own state (null for anonymous callers). */
    private PersonalStateDto personal;

}
