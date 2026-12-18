package mk.ukim.finki.wp.kino.dto.api;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * The caller's relationship to a title, shown on details pages. {@code rating} is the
 * user's own score (1–10) or {@code null} when they have not rated it.
 */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class PersonalStateDto {
    private boolean inWatchlist;
    private boolean favorite;
    private Integer rating;

    public boolean isInWatchlist() {
        return inWatchlist;
    }

    public boolean isFavorite() {
        return favorite;
    }
}
