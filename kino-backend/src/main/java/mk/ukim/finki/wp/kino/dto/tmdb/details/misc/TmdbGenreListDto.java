package mk.ukim.finki.wp.kino.dto.tmdb.details.misc;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/** TMDB's {"genres": [...]} response envelope. */
@Getter
@Setter
@NoArgsConstructor
public class TmdbGenreListDto {
    private List<TmdbGenreDto> genres;

    public TmdbGenreListDto(List<TmdbGenreDto> genres) {
        this.genres = genres;
    }
}
