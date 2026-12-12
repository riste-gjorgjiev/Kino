package mk.ukim.finki.wp.kino.dto.api;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * The caller's relationship to a title, shown on details pages.
 */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class PersonalStateDto {
    private boolean inWatchlist;

    public boolean isInWatchlist() {
        return inWatchlist;
    }
}
