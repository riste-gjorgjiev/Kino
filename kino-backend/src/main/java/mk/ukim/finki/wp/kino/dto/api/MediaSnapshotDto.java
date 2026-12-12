package mk.ukim.finki.wp.kino.dto.api;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Display data for a saved title, captured when it is saved so a watchlist does
 * not depend on TMDB being reachable.
 */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class MediaSnapshotDto {
    private String title;
    private String subtitle;
    private String posterUrl;
    private String releaseDate;
    private Double rating;
}
