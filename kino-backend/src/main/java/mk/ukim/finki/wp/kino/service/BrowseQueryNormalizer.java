package mk.ukim.finki.wp.kino.service;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import mk.ukim.finki.wp.kino.dto.api.BrowseRequest;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.exception.InvalidBrowseRequestException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.Set;

/** Turns canonical and S1 bookmark parameters into one upstream query. */
@Component
public class BrowseQueryNormalizer {

    private final Clock clock;
    private final Validator validator;

    @Autowired
    public BrowseQueryNormalizer(Clock clock, Validator validator) {
        this.clock = clock;
        this.validator = validator;
    }

    /** Convenience constructor for focused unit tests and non-Spring callers. */
    public BrowseQueryNormalizer(Clock clock) {
        this(clock, Validation.buildDefaultValidatorFactory().getValidator());
    }

    public BrowseQuery normalize(BrowseRequest request, MediaType mediaType) {
        if (request == null) {
            throw new InvalidBrowseRequestException("request", "Browse filters are required");
        }
        if (request.getPage() < 1 || request.getPage() > 500) {
            throw new InvalidBrowseRequestException("page", "page must be between 1 and 500");
        }
        Set<ConstraintViolation<BrowseRequest>> violations = validator.validate(request);
        if (!violations.isEmpty()) {
            throw new ConstraintViolationException(violations);
        }
        if (mediaType != MediaType.MOVIE && mediaType != MediaType.TV) {
            throw new InvalidBrowseRequestException("mediaType", "Browse is available for movies and TV only");
        }

        String category = request.getCategory();
        validateCategory(category, mediaType);

        boolean hasYear = request.getYear() != null;
        boolean hasDecade = request.getDecade() != null;
        boolean hasLegacyRange = request.getYearFrom() != null || request.getYearTo() != null;
        boolean hasGenre = request.getGenreId() != null;
        boolean hasRating = request.getMinRating() != null;
        boolean hasSort = request.getSortBy() != null;
        boolean hasFilter = hasYear || hasDecade || hasLegacyRange || hasGenre || hasRating
                || hasSort || category != null;

        String window = effectiveWindow(request.getPopularWindow(), category, hasFilter);
        boolean trending = "week".equals(window)
                && !hasYear && !hasDecade && !hasLegacyRange && !hasGenre && !hasRating && !hasSort
                && (category == null || "trending".equals(category));

        if (trending) {
            return new BrowseQuery(
                    BrowseSource.TRENDING, "week", null, null, null, request.getPage(),
                    null, null, null, null, null);
        }

        LocalDate today = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        LocalDate dateFrom = null;
        LocalDate dateTo = null;
        LocalDate airDateFrom = null;
        LocalDate airDateTo = null;

        switch (window) {
            case "week" -> {
                dateFrom = today.minusDays(7);
                dateTo = today;
            }
            case "month" -> {
                dateFrom = today.minusDays(30);
                dateTo = today;
            }
            case "year" -> {
                dateFrom = LocalDate.of(today.getYear(), 1, 1);
                dateTo = LocalDate.of(today.getYear(), 12, 31);
            }
            case "all_time" -> {
                // Discover intentionally has no implicit date bounds for all-time.
            }
            default -> throw new InvalidBrowseRequestException("popularWindow", "Unsupported popularWindow");
        }

        // Category-specific S1 sources are discover queries, not current-page filters.
        if ("upcoming".equals(category)) {
            dateFrom = today;
            dateTo = null;
        } else if ("on-the-air".equals(category)) {
            airDateFrom = today;
            airDateTo = today.plusDays(7);
        }

        // Explicit dates always replace implicit window/category release-date bounds.
        if (hasYear) {
            dateFrom = LocalDate.of(request.getYear(), 1, 1);
            dateTo = LocalDate.of(request.getYear(), 12, 31);
        } else if (hasDecade) {
            dateFrom = LocalDate.of(request.getDecade(), 1, 1);
            dateTo = LocalDate.of(request.getDecade() + 9, 12, 31);
        }
        if (hasLegacyRange) {
            dateFrom = request.getYearFrom() == null
                    ? null : LocalDate.of(request.getYearFrom(), 1, 1);
            dateTo = request.getYearTo() == null
                    ? null : LocalDate.of(request.getYearTo(), 12, 31);
        }

        String sortBy = normalizeSort(request.getSortBy(), request.getSortOrder(), mediaType);
        if (sortBy == null) {
            sortBy = defaultSort(category);
        }

        return new BrowseQuery(
                BrowseSource.DISCOVER,
                null,
                request.getGenreId(),
                request.getMinRating(),
                sortBy,
                request.getPage(),
                dateFrom,
                dateTo,
                airDateFrom,
                airDateTo,
                "vote_average.desc".equals(sortBy) ? 50 : null);
    }

    private static String effectiveWindow(String explicitWindow, String category, boolean hasFilter) {
        if (explicitWindow != null) {
            return explicitWindow;
        }
        if ("popular".equals(category) || "top-rated".equals(category)
                || "upcoming".equals(category) || "on-the-air".equals(category)) {
            return "all_time";
        }
        if ("trending".equals(category)) {
            return "week";
        }
        // With no filters the canonical landing page is weekly trending.  Any
        // other filter without a window is an all-time discover request.
        return hasFilter ? "all_time" : "week";
    }

    private static String defaultSort(String category) {
        if ("top-rated".equals(category)) {
            return "vote_average.desc";
        }
        if ("upcoming".equals(category)) {
            return "primary_release_date.asc";
        }
        return "popularity.desc";
    }

    private static String normalizeSort(String rawSort, String rawOrder, MediaType mediaType) {
        if (rawSort == null) {
            return null;
        }
        String order = rawOrder == null ? "asc" : rawOrder.toLowerCase(Locale.ROOT);
        return switch (rawSort) {
            case "rating" -> "vote_average." + order;
            case "rating_desc" -> "vote_average.desc";
            case "date" -> (mediaType == MediaType.MOVIE ? "primary_release_date" : "first_air_date") + "." + order;
            case "title" -> (mediaType == MediaType.MOVIE ? "title" : "name") + "." + order;
            case "popularity.desc", "vote_average.asc", "vote_average.desc" -> rawSort;
            case "primary_release_date.asc", "primary_release_date.desc" ->
                    (mediaType == MediaType.MOVIE ? "primary_release_date" : "first_air_date")
                            + rawSort.substring("primary_release_date".length());
            case "first_air_date.asc", "first_air_date.desc" -> {
                if (mediaType != MediaType.TV) {
                    throw new InvalidBrowseRequestException("sortBy", "first_air_date sorts are TV-only");
                }
                yield rawSort;
            }
            case "title.asc", "title.desc" ->
                    (mediaType == MediaType.MOVIE ? "title" : "name") + rawSort.substring("title".length());
            case "name.asc", "name.desc" -> {
                if (mediaType != MediaType.TV) {
                    throw new InvalidBrowseRequestException("sortBy", "name sorts are TV-only");
                }
                yield rawSort;
            }
            default -> throw new InvalidBrowseRequestException("sortBy", "Unsupported sortBy value");
        };
    }

    private static void validateCategory(String category, MediaType mediaType) {
        if ("upcoming".equals(category) && mediaType != MediaType.MOVIE) {
            throw new InvalidBrowseRequestException("category", "upcoming is a movie category");
        }
        if ("on-the-air".equals(category) && mediaType != MediaType.TV) {
            throw new InvalidBrowseRequestException("category", "on-the-air is a TV category");
        }
    }
}
