package mk.ukim.finki.wp.kino.dto.api;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Total number of saved titles (watchlist/favorites/ratings) for the caller, used for nav badges.
 */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class CountDto {
    private long count;
}
