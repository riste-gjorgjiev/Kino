package mk.ukim.finki.wp.kino.dto.api;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class EpisodeDto {
    private Long id;
    private Integer seasonNumber;
    private Integer episodeNumber;
    private String name;
    private String overview;
    private String stillUrl;
    private String airDate;
    private Integer runtimeMinutes;
    private Double rating;
    private Integer voteCount;
    /** Viewer-specific state; always null in the shared TMDB cache and for guests. */
    private PersonalStateDto personal;

    /** Original constructor retained for TMDB mapping and existing callers. */
    public EpisodeDto(Long id, Integer seasonNumber, Integer episodeNumber, String name, String overview,
                      String stillUrl, String airDate, Integer runtimeMinutes, Double rating, Integer voteCount) {
        this(id, seasonNumber, episodeNumber, name, overview, stillUrl, airDate, runtimeMinutes,
                rating, voteCount, null);
    }
}
