package mk.ukim.finki.wp.kino.watchlist.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Total number of saved titles for the caller, used for the nav badge.
 */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class WatchlistCountDto {
    private long count;
}
