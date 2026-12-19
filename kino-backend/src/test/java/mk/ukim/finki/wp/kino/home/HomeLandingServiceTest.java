package mk.ukim.finki.wp.kino.home;

import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreditsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCrewDto;
import mk.ukim.finki.wp.kino.home.dto.HomeLandingDto;
import mk.ukim.finki.wp.kino.service.MediaCardMapper;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class HomeLandingServiceTest {

    @Mock
    private TmdbClient tmdbClient;

    private HomeLandingService service;

    @BeforeEach
    void setUp() {
        ImageUrlBuilder images = new ImageUrlBuilder("https://image.tmdb.org/t/p/w500");
        service = new HomeLandingService(tmdbClient, new MediaCardMapper(images), images);
    }

    @Test
    void mapsHeroDetailsAndDirectorsWithThreeMoviesAndThreeTvCards() {
        List<TmdbMovieDto> movies = List.of(
                movie(1L, "Hero", "2026-02-03"),
                movie(2L, "Movie 2", "2025-01-01"),
                movie(3L, "Movie 3", "2024-01-01"),
                movie(4L, "Movie 4", "2023-01-01"));
        List<TmdbTvDto> tvShows = List.of(tv(11L), tv(12L), tv(13L), tv(14L));
        when(tmdbClient.getTrendingMovies("day", 1)).thenReturn(page(movies));
        when(tmdbClient.getTrendingTvShows("day", 1)).thenReturn(page(tvShows));

        TmdbMovieDetailsDto details = new TmdbMovieDetailsDto();
        details.setBackdropPath("/hero-backdrop.jpg");
        details.setTagline("  A hero tagline  ");
        when(tmdbClient.getMovieDetails(1L)).thenReturn(details);
        TmdbCreditsDto credits = new TmdbCreditsDto();
        credits.setCrew(List.of(
                crew("Director One", "Director"),
                crew("Director One", "Director"),
                crew("  ", "Director"),
                crew("Producer", "Producer"),
                crew("Director Two", "director")));
        when(tmdbClient.getMovieCredits(1L)).thenReturn(credits);

        HomeLandingDto result = service.getLanding();

        assertNotNull(result.hero());
        assertEquals(1L, result.hero().id());
        assertEquals(MediaType.MOVIE, result.hero().mediaType());
        assertEquals("Hero", result.hero().title());
        assertEquals(2026, result.hero().releaseYear());
        assertEquals("https://image.tmdb.org/t/p/w500/hero-backdrop.jpg", result.hero().backdropUrl());
        assertEquals("A hero tagline", result.hero().tagline());
        assertEquals(List.of("Director One", "Director Two"), result.hero().directors());

        assertEquals(6, result.popular().size());
        assertEquals(List.of(1L, 2L, 3L, 11L, 12L, 13L), result.popular().stream()
                .map(MediaCardDto::getId).toList());
        assertEquals(MediaType.MOVIE, result.popular().getFirst().getMediaType());
        assertEquals(MediaType.TV, result.popular().get(3).getMediaType());
        assertEquals("https://image.tmdb.org/t/p/w500/poster-1.jpg", result.popular().getFirst().getPosterUrl());
        verify(tmdbClient).getMovieDetails(1L);
        verify(tmdbClient).getMovieCredits(1L);
        verify(tmdbClient, never()).getMovieDetails(2L);
        verify(tmdbClient, never()).getMovieCredits(2L);
    }

    @Test
    void backfillsFromMoviesWhenTvHasFewerThanThree() {
        when(tmdbClient.getTrendingMovies("day", 1)).thenReturn(page(List.of(
                movie(1L, "One", "2026-01-01"), movie(2L, "Two", "2026-01-01"),
                movie(3L, "Three", "2026-01-01"), movie(4L, "Four", "2026-01-01"),
                movie(5L, "Five", "2026-01-01"))));
        when(tmdbClient.getTrendingTvShows("day", 1)).thenReturn(page(List.of(tv(21L))));

        HomeLandingDto result = service.getLanding();

        assertEquals(List.of(1L, 2L, 3L, 4L, 5L, 21L), result.popular().stream()
                .map(MediaCardDto::getId).toList());
    }

    @Test
    void backfillsFromTvWhenMoviesHaveFewerThanThree() {
        when(tmdbClient.getTrendingMovies("day", 1))
                .thenReturn(page(List.of(movie(1L, "Only movie", "2026-01-01"))));
        when(tmdbClient.getTrendingTvShows("day", 1))
                .thenReturn(page(List.of(tv(11L), tv(12L), tv(13L), tv(14L), tv(15L))));

        HomeLandingDto result = service.getLanding();

        assertEquals(List.of(1L, 11L, 12L, 13L, 14L, 15L), result.popular().stream()
                .map(MediaCardDto::getId).toList());
    }

    @Test
    void emptyTrendingResultsReturnNullHeroAndEmptyPopular() {
        when(tmdbClient.getTrendingMovies("day", 1)).thenReturn(page(List.of()));
        when(tmdbClient.getTrendingTvShows("day", 1)).thenReturn(page(List.of()));

        HomeLandingDto result = service.getLanding();

        assertNull(result.hero());
        assertTrue(result.popular().isEmpty());
        verify(tmdbClient, never()).getMovieDetails(anyLong());
        verify(tmdbClient, never()).getMovieCredits(anyLong());
    }

    @Test
    void nullPagesAndMissingHeroMetadataAreGraceful() {
        when(tmdbClient.getTrendingMovies("day", 1)).thenReturn(null);
        when(tmdbClient.getTrendingTvShows("day", 1)).thenReturn(null);

        HomeLandingDto empty = service.getLanding();
        assertNull(empty.hero());
        assertTrue(empty.popular().isEmpty());

        reset(tmdbClient);
        TmdbMovieDto movie = movie(1L, "Hero", null);
        when(tmdbClient.getTrendingMovies("day", 1)).thenReturn(page(List.of(movie)));
        when(tmdbClient.getTrendingTvShows("day", 1)).thenReturn(new TmdbPagedResponse<>(1, null, 1, 0));
        when(tmdbClient.getMovieDetails(1L)).thenReturn(new TmdbMovieDetailsDto());
        when(tmdbClient.getMovieCredits(1L)).thenReturn(new TmdbCreditsDto());

        HomeLandingDto result = service.getLanding();
        assertNotNull(result.hero());
        assertNull(result.hero().releaseYear());
        assertNull(result.hero().backdropUrl());
        assertNull(result.hero().tagline());
        assertTrue(result.hero().directors().isEmpty());
        assertEquals(1, result.popular().size());
    }

    @Test
    void heroMetadataFailuresDoNotDiscardPopularCards() {
        when(tmdbClient.getTrendingMovies("day", 1))
                .thenReturn(page(List.of(movie(1L, "Hero", "2026-01-01"))));
        when(tmdbClient.getTrendingTvShows("day", 1)).thenReturn(page(List.of(tv(11L))));
        when(tmdbClient.getMovieDetails(1L)).thenThrow(new IllegalStateException("details unavailable"));
        when(tmdbClient.getMovieCredits(1L)).thenThrow(new IllegalStateException("credits unavailable"));

        HomeLandingDto result = service.getLanding();

        assertNotNull(result.hero());
        assertNull(result.hero().backdropUrl());
        assertTrue(result.hero().directors().isEmpty());
        assertEquals(2, result.popular().size());
    }

    @Test
    void independentTrendingAndHeroMetadataCallsAreConcurrent() {
        CountDownLatch trending = new CountDownLatch(2);
        CountDownLatch metadata = new CountDownLatch(2);
        when(tmdbClient.getTrendingMovies("day", 1)).thenAnswer(ignored ->
                afterBoth(trending, page(List.of(movie(1L, "Hero", "2026-01-01")))));
        when(tmdbClient.getTrendingTvShows("day", 1)).thenAnswer(ignored ->
                afterBoth(trending, page(List.of())));
        when(tmdbClient.getMovieDetails(1L)).thenAnswer(ignored ->
                afterBoth(metadata, new TmdbMovieDetailsDto()));
        when(tmdbClient.getMovieCredits(1L)).thenAnswer(ignored ->
                afterBoth(metadata, new TmdbCreditsDto()));

        HomeLandingDto result = service.getLanding();

        assertNotNull(result.hero());
        verify(tmdbClient).getTrendingMovies("day", 1);
        verify(tmdbClient).getTrendingTvShows("day", 1);
        verify(tmdbClient).getMovieDetails(1L);
        verify(tmdbClient).getMovieCredits(1L);
    }

    private static <T> T afterBoth(CountDownLatch latch, T value) {
        latch.countDown();
        try {
            assertTrue(latch.await(2, TimeUnit.SECONDS), "independent TMDB calls were not concurrent");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            fail(ex);
        }
        return value;
    }

    private static TmdbMovieDto movie(long id, String title, String releaseDate) {
        return new TmdbMovieDto(id, title, null, "/poster-" + id + ".jpg",
                "/backdrop-" + id + ".jpg", releaseDate, 7.5);
    }

    private static TmdbTvDto tv(long id) {
        return new TmdbTvDto(id, "TV " + id, null, "/tv-" + id + ".jpg",
                "/tv-backdrop-" + id + ".jpg", "2025-01-01", 8.0);
    }

    private static TmdbCrewDto crew(String name, String job) {
        TmdbCrewDto crew = new TmdbCrewDto();
        crew.setName(name);
        crew.setJob(job);
        return crew;
    }

    private static <T> TmdbPagedResponse<T> page(List<T> results) {
        return new TmdbPagedResponse<>(1, results, 1, results.size());
    }
}
