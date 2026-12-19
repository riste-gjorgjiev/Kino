package mk.ukim.finki.wp.kino.service;

import jakarta.validation.ConstraintViolationException;
import mk.ukim.finki.wp.kino.dto.api.BrowseRequest;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.exception.InvalidBrowseRequestException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;

class BrowseQueryNormalizerTest {
    private BrowseQueryNormalizer normalizer;

    @BeforeEach
    void setUp() {
        normalizer = new BrowseQueryNormalizer(Clock.fixed(
                Instant.parse("2026-12-19T12:00:00Z"), ZoneOffset.UTC));
    }

    private static BrowseRequest request() {
        return new BrowseRequest();
    }

    private BrowseQuery movie(BrowseRequest request) {
        return normalizer.normalize(request, MediaType.MOVIE);
    }

    private BrowseQuery tv(BrowseRequest request) {
        return normalizer.normalize(request, MediaType.TV);
    }

    @Test
    void noFiltersAndPageOnlyUseWeeklyTrending() {
        BrowseQuery defaultQuery = movie(request());
        BrowseRequest page = request();
        page.setPage(500);

        assertEquals(BrowseSource.TRENDING, defaultQuery.source());
        assertEquals("week", defaultQuery.trendingWindow());
        assertEquals(1, defaultQuery.page());
        assertEquals(BrowseSource.TRENDING, movie(page).source());
        assertEquals(500, movie(page).page());
        assertEquals(BrowseSource.TRENDING, tv(request()).source());
        assertEquals("week", tv(request()).trendingWindow());
    }

    @Test
    void filterOrExplicitSortWithoutWindowIsAllTimeDiscover() {
        BrowseRequest genre = request();
        genre.setGenreId(878L);
        BrowseQuery genreQuery = movie(genre);
        assertEquals(BrowseSource.DISCOVER, genreQuery.source());
        assertEquals("popularity.desc", genreQuery.sortBy());
        assertNull(genreQuery.dateFrom());
        assertNull(genreQuery.dateTo());
        assertEquals(878L, genreQuery.genreId());

        BrowseRequest sort = request();
        sort.setSortBy("primary_release_date.desc");
        BrowseQuery sortQuery = movie(sort);
        assertEquals(BrowseSource.DISCOVER, sortQuery.source());
        assertNull(sortQuery.dateFrom());
        assertNull(sortQuery.dateTo());
        assertEquals("primary_release_date.desc", sortQuery.sortBy());
    }

    @Test
    void explicitWeekAloneTrendsButWeekWithFilterUsesRollingDiscoverDates() {
        BrowseRequest week = request();
        week.setPopularWindow("week");
        assertEquals(BrowseSource.TRENDING, movie(week).source());

        week.setGenreId(12L);
        BrowseQuery query = movie(week);
        assertEquals(BrowseSource.DISCOVER, query.source());
        assertEquals(LocalDate.of(2026, 12, 12), query.dateFrom());
        assertEquals(LocalDate.of(2026, 12, 19), query.dateTo());
    }

    @Test
    void monthYearAndAllTimeHaveExactWindowBounds() {
        BrowseRequest month = request();
        month.setPopularWindow("month");
        BrowseQuery monthQuery = movie(month);
        assertEquals(LocalDate.of(2026, 11, 19), monthQuery.dateFrom());
        assertEquals(LocalDate.of(2026, 12, 19), monthQuery.dateTo());

        BrowseRequest yearWindow = request();
        yearWindow.setPopularWindow("year");
        BrowseQuery yearQuery = tv(yearWindow);
        assertEquals(LocalDate.of(2026, 1, 1), yearQuery.dateFrom());
        assertEquals(LocalDate.of(2026, 12, 31), yearQuery.dateTo());

        BrowseRequest allTime = request();
        allTime.setPopularWindow("all_time");
        BrowseQuery allTimeQuery = movie(allTime);
        assertEquals(BrowseSource.DISCOVER, allTimeQuery.source());
        assertNull(allTimeQuery.dateFrom());
        assertNull(allTimeQuery.dateTo());
    }

    @Test
    void explicitYearAndDecadeOverrideWindowAndUseMediaDateFields() {
        BrowseRequest year = request();
        year.setPopularWindow("week");
        year.setYear(2020);
        BrowseQuery movie = movie(year);
        assertEquals(LocalDate.of(2020, 1, 1), movie.dateFrom());
        assertEquals(LocalDate.of(2020, 12, 31), movie.dateTo());

        BrowseRequest decade = request();
        decade.setPopularWindow("month");
        decade.setDecade(2020);
        BrowseQuery tv = tv(decade);
        assertEquals(LocalDate.of(2020, 1, 1), tv.dateFrom());
        assertEquals(LocalDate.of(2029, 12, 31), tv.dateTo());
    }

    @Test
    void legacyRangesAreExactAndOverrideWindowWithoutImplicitOppositeBound() {
        BrowseRequest range = request();
        range.setPopularWindow("month");
        range.setYearFrom(2001);
        range.setYearTo(2005);
        BrowseQuery query = movie(range);
        assertEquals(LocalDate.of(2001, 1, 1), query.dateFrom());
        assertEquals(LocalDate.of(2005, 12, 31), query.dateTo());

        BrowseRequest fromOnly = request();
        fromOnly.setPopularWindow("month");
        fromOnly.setYearFrom(2001);
        BrowseQuery fromQuery = movie(fromOnly);
        assertEquals(LocalDate.of(2001, 1, 1), fromQuery.dateFrom());
        assertNull(fromQuery.dateTo());
    }

    @Test
    void genreRatingSortAndVoteGuardAreNormalized() {
        BrowseRequest request = request();
        request.setGenreId(28L);
        request.setMinRating(7.5);
        request.setSortBy("vote_average.desc");
        BrowseQuery query = movie(request);
        assertEquals(28L, query.genreId());
        assertEquals(7.5, query.minRating());
        assertEquals("vote_average.desc", query.sortBy());
        assertEquals(50, query.voteCountGte());

        request.setSortBy("vote_average.asc");
        assertNull(movie(request).voteCountGte());
    }

    @Test
    void movieAndTvSortFieldsDiffer() {
        BrowseRequest request = request();
        request.setSortBy("primary_release_date.desc");
        assertEquals("primary_release_date.desc", movie(request).sortBy());
        assertEquals("first_air_date.desc", tv(request).sortBy());

        request.setSortBy("title.asc");
        assertEquals("title.asc", movie(request).sortBy());
        assertEquals("name.asc", tv(request).sortBy());
    }

    @Test
    void everyLegacySortAliasIsLosslesslyNormalized() {
        BrowseRequest request = request();
        request.setSortBy("rating");
        request.setSortOrder("desc");
        assertEquals("vote_average.desc", movie(request).sortBy());
        assertEquals(50, movie(request).voteCountGte());

        request.setSortOrder("asc");
        assertEquals("vote_average.asc", movie(request).sortBy());

        request.setSortBy("date");
        request.setSortOrder("desc");
        assertEquals("primary_release_date.desc", movie(request).sortBy());
        assertEquals("first_air_date.desc", tv(request).sortBy());

        request.setSortBy("title");
        request.setSortOrder("asc");
        assertEquals("title.asc", movie(request).sortBy());
        assertEquals("name.asc", tv(request).sortBy());

        request.setSortBy("rating_desc");
        request.setSortOrder(null);
        assertEquals("vote_average.desc", movie(request).sortBy());
    }

    @Test
    void legacyDefaultsMatchBookmarkSemantics() {
        BrowseRequest rating = request();
        rating.setSortBy("rating");
        assertEquals("vote_average.asc", movie(rating).sortBy());
        BrowseRequest title = request();
        title.setSortBy("title");
        assertEquals("title.asc", movie(title).sortBy());
    }

    @Test
    void categoryBookmarksUseDiscoverAndTheirSpecialDates() {
        BrowseRequest popular = request();
        popular.setCategory("popular");
        BrowseQuery popularQuery = movie(popular);
        assertEquals(BrowseSource.DISCOVER, popularQuery.source());
        assertEquals("popularity.desc", popularQuery.sortBy());
        assertNull(popularQuery.dateFrom());

        BrowseRequest trending = request();
        trending.setCategory("trending");
        assertEquals(BrowseSource.TRENDING, movie(trending).source());

        BrowseRequest top = request();
        top.setCategory("top-rated");
        assertEquals("vote_average.desc", movie(top).sortBy());
        assertEquals(50, movie(top).voteCountGte());

        BrowseRequest upcoming = request();
        upcoming.setCategory("upcoming");
        BrowseQuery upcomingQuery = movie(upcoming);
        assertEquals(LocalDate.of(2026, 12, 19), upcomingQuery.dateFrom());
        assertEquals("primary_release_date.asc", upcomingQuery.sortBy());

        BrowseRequest onAir = request();
        onAir.setCategory("on-the-air");
        BrowseQuery onAirQuery = tv(onAir);
        assertEquals(LocalDate.of(2026, 12, 19), onAirQuery.airDateFrom());
        assertEquals(LocalDate.of(2026, 12, 26), onAirQuery.airDateTo());
    }

    @Test
    void topRatedAcceptsCanonicalAndLegacyDescendingSortAliases() {
        BrowseRequest canonical = request();
        canonical.setCategory("top-rated");
        canonical.setSortBy("vote_average.desc");
        BrowseQuery canonicalQuery = movie(canonical);
        assertEquals("vote_average.desc", canonicalQuery.sortBy());
        assertEquals(50, canonicalQuery.voteCountGte());

        BrowseRequest legacy = request();
        legacy.setCategory("top-rated");
        legacy.setSortBy("rating");
        legacy.setSortOrder("desc");
        assertEquals(canonicalQuery, movie(legacy));
    }

    @Test
    void aliasesProduceTheSameNormalizedCacheKey() {
        BrowseRequest alias = request();
        alias.setSortBy("rating_desc");
        BrowseRequest canonical = request();
        canonical.setSortBy("vote_average.desc");
        assertEquals(movie(alias), movie(canonical));

        BrowseRequest legacyRange = request();
        legacyRange.setYearFrom(2020);
        legacyRange.setYearTo(2020);
        BrowseRequest exactYear = request();
        exactYear.setYear(2020);
        assertEquals(movie(legacyRange), movie(exactYear));
    }

    @Test
    void classLevelAndFieldValidationRejectInvalidCombinations() {
        BrowseRequest both = request();
        both.setYear(2020);
        both.setDecade(2020);
        assertThrows(ConstraintViolationException.class, () -> movie(both));

        BrowseRequest misaligned = request();
        misaligned.setDecade(2021);
        assertThrows(ConstraintViolationException.class, () -> movie(misaligned));

        BrowseRequest reversed = request();
        reversed.setYearFrom(2022);
        reversed.setYearTo(2020);
        assertThrows(ConstraintViolationException.class, () -> movie(reversed));

        BrowseRequest conflict = request();
        conflict.setYear(2020);
        conflict.setYearFrom(2019);
        assertThrows(ConstraintViolationException.class, () -> movie(conflict));

        BrowseRequest page = request();
        page.setPage(501);
        assertEquals("page", assertThrows(InvalidBrowseRequestException.class, () -> movie(page)).getField());
        page.setPage(0);
        assertEquals("page", assertThrows(InvalidBrowseRequestException.class, () -> movie(page)).getField());

        BrowseRequest categoryWindow = request();
        categoryWindow.setCategory("popular");
        categoryWindow.setPopularWindow("month");
        assertThrows(ConstraintViolationException.class, () -> movie(categoryWindow));

        BrowseRequest categoryDate = request();
        categoryDate.setCategory("upcoming");
        categoryDate.setYear(2020);
        assertThrows(ConstraintViolationException.class, () -> movie(categoryDate));

        BrowseRequest categorySort = request();
        categorySort.setCategory("top-rated");
        categorySort.setSortBy("rating");
        assertThrows(ConstraintViolationException.class, () -> movie(categorySort));

        BrowseRequest aliasOrder = request();
        aliasOrder.setSortBy("rating_desc");
        aliasOrder.setSortOrder("asc");
        assertThrows(ConstraintViolationException.class, () -> movie(aliasOrder));
    }

    @Test
    void mediaSpecificErrorsHaveDedicatedException() {
        assertEquals("request", assertThrows(InvalidBrowseRequestException.class,
                () -> normalizer.normalize(null, MediaType.MOVIE)).getField());

        BrowseRequest movieSort = request();
        movieSort.setSortBy("first_air_date.desc");
        InvalidBrowseRequestException sortError = assertThrows(InvalidBrowseRequestException.class,
                () -> movie(movieSort));
        assertEquals("sortBy", sortError.getField());

        BrowseRequest tvUpcoming = request();
        tvUpcoming.setCategory("upcoming");
        assertEquals("category", assertThrows(InvalidBrowseRequestException.class,
                () -> tv(tvUpcoming)).getField());

        BrowseRequest movieOnAir = request();
        movieOnAir.setCategory("on-the-air");
        assertEquals("category", assertThrows(InvalidBrowseRequestException.class,
                () -> movie(movieOnAir)).getField());
    }
}
