package mk.ukim.finki.wp.kino.service;

import java.time.LocalDate;

/**
 * Immutable, canonical browse query and cache key.  It contains only values
 * which affect the upstream request; raw parameter order and legacy aliases
 * have already been removed by {@link BrowseQueryNormalizer}.
 */
public record BrowseQuery(
        BrowseSource source,
        String trendingWindow,
        Long genreId,
        Double minRating,
        String sortBy,
        int page,
        LocalDate dateFrom,
        LocalDate dateTo,
        LocalDate airDateFrom,
        LocalDate airDateTo,
        Integer voteCountGte
) {
    public boolean isTrending() {
        return source == BrowseSource.TRENDING;
    }
}
