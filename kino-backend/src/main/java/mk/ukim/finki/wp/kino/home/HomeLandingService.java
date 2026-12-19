package mk.ukim.finki.wp.kino.home;

import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreditsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCrewDto;
import mk.ukim.finki.wp.kino.home.dto.HomeHeroDto;
import mk.ukim.finki.wp.kino.home.dto.HomeLandingDto;
import mk.ukim.finki.wp.kino.service.MediaCardMapper;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.function.Supplier;
import java.util.concurrent.CompletableFuture;

/** Builds the public, user-agnostic home page from the two daily trending feeds. */
@Service
public class HomeLandingService {

    private static final int POPULAR_LIMIT = 6;
    private static final int PER_CATEGORY_LIMIT = 3;

    private final TmdbClient tmdbClient;
    private final MediaCardMapper mediaCardMapper;
    private final ImageUrlBuilder imageUrlBuilder;

    public HomeLandingService(TmdbClient tmdbClient,
                              MediaCardMapper mediaCardMapper,
                              ImageUrlBuilder imageUrlBuilder) {
        this.tmdbClient = tmdbClient;
        this.mediaCardMapper = mediaCardMapper;
        this.imageUrlBuilder = imageUrlBuilder;
    }

    @Cacheable(cacheNames = "homeLanding", key = "'landing'")
    public HomeLandingDto getLanding() {
        // Independent feeds can be fetched together; cold-start latency directly
        // affects the public hero's LCP. Join only after both requests are started.
        CompletableFuture<List<TmdbMovieDto>> moviesFuture = CompletableFuture.supplyAsync(
                () -> results(tmdbClient.getTrendingMovies("day", 1)));
        CompletableFuture<List<TmdbTvDto>> tvFuture = CompletableFuture.supplyAsync(
                () -> results(tmdbClient.getTrendingTvShows("day", 1)));
        List<TmdbMovieDto> movies = moviesFuture.join();
        List<TmdbTvDto> tvShows = tvFuture.join();

        HomeHeroDto hero = movies.isEmpty() ? null : hero(movies.getFirst());
        return new HomeLandingDto(hero, popular(movies, tvShows));
    }

    private HomeHeroDto hero(TmdbMovieDto movie) {
        // Details and credits are independent and may also be resolved together.
        // A failure in either one must not discard the otherwise usable trending rows.
        CompletableFuture<TmdbMovieDetailsDto> detailsFuture = CompletableFuture.supplyAsync(
                () -> safeCall(() -> tmdbClient.getMovieDetails(movie.getId())));
        CompletableFuture<TmdbCreditsDto> creditsFuture = CompletableFuture.supplyAsync(
                () -> safeCall(() -> tmdbClient.getMovieCredits(movie.getId())));
        TmdbMovieDetailsDto details = detailsFuture.join();
        TmdbCreditsDto credits = creditsFuture.join();

        return new HomeHeroDto(
                movie.getId(),
                MediaType.MOVIE,
                movie.getTitle(),
                releaseYear(movie.getReleaseDate()),
                details == null ? null : imageUrlBuilder.build(details.getBackdropPath()),
                details == null ? null : blankToNull(details.getTagline()),
                directors(credits)
        );
    }

    private List<MediaCardDto> popular(List<TmdbMovieDto> movies, List<TmdbTvDto> tvShows) {
        int movieCount = Math.min(PER_CATEGORY_LIMIT, movies.size());
        int tvCount = Math.min(PER_CATEGORY_LIMIT, tvShows.size());
        int remaining = POPULAR_LIMIT - movieCount - tvCount;

        int extraMovies = Math.min(remaining, movies.size() - movieCount);
        movieCount += extraMovies;
        remaining -= extraMovies;
        int extraTv = Math.min(remaining, tvShows.size() - tvCount);
        tvCount += extraTv;

        List<MediaCardDto> popular = new ArrayList<>(movieCount + tvCount);
        movies.stream().limit(movieCount).map(mediaCardMapper::toCard).forEach(popular::add);
        tvShows.stream().limit(tvCount).map(mediaCardMapper::toCard).forEach(popular::add);
        return List.copyOf(popular);
    }

    private static List<String> directors(TmdbCreditsDto credits) {
        if (credits == null || credits.getCrew() == null) {
            return List.of();
        }
        return credits.getCrew().stream()
                .filter(Objects::nonNull)
                .filter(crew -> crew.getJob() != null && crew.getJob().equalsIgnoreCase("Director"))
                .map(TmdbCrewDto::getName)
                .filter(name -> name != null && !name.isBlank())
                .map(String::trim)
                .distinct()
                .toList();
    }

    private static Integer releaseYear(String releaseDate) {
        if (releaseDate == null || releaseDate.length() < 4) {
            return null;
        }
        try {
            return Integer.valueOf(releaseDate.substring(0, 4));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private static <T> List<T> results(TmdbPagedResponse<T> response) {
        if (response == null || response.getResults() == null) {
            return List.of();
        }
        return response.getResults().stream().filter(Objects::nonNull).toList();
    }

    private static <T> T safeCall(Supplier<T> call) {
        try {
            return call.get();
        } catch (RuntimeException e) {
            return null;
        }
    }
}
