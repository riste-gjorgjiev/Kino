package mk.ukim.finki.wp.kino.dto.api;

/**
 * What kind of title a watchlist entry points at. Separate from {@link MediaType}
 * because the database must tell a TV show apart from one of its episodes.
 * Serialises as {@code "MOVIE"}/{@code "TV"}/{@code "EPISODE"}.
 */
public enum MediaItemType {
    MOVIE,
    TV,
    EPISODE
}
