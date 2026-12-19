package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.api.GenreDto;
import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreListDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;

/** TMDB-backed browse operations.  The normalized record is the complete cache key. */
@Service
public class BrowseCacheService {
    private static final int MAX_TMDB_PAGE = 500;

    private final TmdbClient tmdbClient;
    private final MediaCardMapper mediaCardMapper;

    public BrowseCacheService(TmdbClient tmdbClient, MediaCardMapper mediaCardMapper) {
        this.tmdbClient = tmdbClient;
        this.mediaCardMapper = mediaCardMapper;
    }

    @Cacheable(cacheNames = "movieBrowse", key = "#query")
    public PagedResponseDto<MediaCardDto> browseMovies(BrowseQuery query) {
        TmdbPagedResponse<TmdbMovieDto> response = query.isTrending()
                ? tmdbClient.getTrendingMovies(query.trendingWindow(), query.page())
                : tmdbClient.discoverMovies(query);
        return moviePage(response, query.page());
    }

    @Cacheable(cacheNames = "tvBrowse", key = "#query")
    public PagedResponseDto<MediaCardDto> browseTv(BrowseQuery query) {
        TmdbPagedResponse<TmdbTvDto> response = query.isTrending()
                ? tmdbClient.getTrendingTvShows(query.trendingWindow(), query.page())
                : tmdbClient.discoverTvShows(query);
        return tvPage(response, query.page());
    }

    @Cacheable(cacheNames = "movieGenres", key = "'all'")
    public List<GenreDto> movieGenres() {
        return genres(tmdbClient.getMovieGenres());
    }

    @Cacheable(cacheNames = "tvGenres", key = "'all'")
    public List<GenreDto> tvGenres() {
        return genres(tmdbClient.getTvGenres());
    }

    private PagedResponseDto<MediaCardDto> moviePage(TmdbPagedResponse<TmdbMovieDto> response, int requestedPage) {
        if (response == null) {
            return new PagedResponseDto<>(requestedPage, 0, List.of(), 0);
        }
        List<MediaCardDto> items = response.getResults() == null ? List.of() : response.getResults().stream()
                .filter(Objects::nonNull)
                .map(mediaCardMapper::toCard)
                .toList();
        return page(items, response.getPage(), response.getTotalPages(), response.getTotalResults(), requestedPage);
    }

    private PagedResponseDto<MediaCardDto> tvPage(TmdbPagedResponse<TmdbTvDto> response, int requestedPage) {
        if (response == null) {
            return new PagedResponseDto<>(requestedPage, 0, List.of(), 0);
        }
        List<MediaCardDto> items = response.getResults() == null ? List.of() : response.getResults().stream()
                .filter(Objects::nonNull)
                .map(mediaCardMapper::toCard)
                .toList();
        return page(items, response.getPage(), response.getTotalPages(), response.getTotalResults(), requestedPage);
    }

    private static PagedResponseDto<MediaCardDto> page(List<MediaCardDto> items, int responsePage,
                                                        int totalPages, int totalResults, int requestedPage) {
        return new PagedResponseDto<>(
                Math.max(responsePage > 0 ? responsePage : requestedPage, 1),
                Math.min(MAX_TMDB_PAGE, Math.max(totalPages, 0)),
                items,
                Math.max(totalResults, 0));
    }

    private static List<GenreDto> genres(TmdbGenreListDto response) {
        if (response == null || response.getGenres() == null) {
            return List.of();
        }
        return response.getGenres().stream()
                .filter(Objects::nonNull)
                .map(BrowseCacheService::genre)
                .toList();
    }

    private static GenreDto genre(TmdbGenreDto genre) {
        return new GenreDto(genre.getId(), genre.getName());
    }
}
