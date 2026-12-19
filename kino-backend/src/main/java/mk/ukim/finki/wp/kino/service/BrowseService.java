package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.api.BrowseRequest;
import mk.ukim.finki.wp.kino.dto.api.GenreDto;
import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import org.springframework.stereotype.Service;

import java.util.List;

/** Public browse facade; normalization happens before the cached method is called. */
@Service
public class BrowseService {
    private final BrowseQueryNormalizer normalizer;
    private final BrowseCacheService cacheService;

    public BrowseService(BrowseQueryNormalizer normalizer, BrowseCacheService cacheService) {
        this.normalizer = normalizer;
        this.cacheService = cacheService;
    }

    public PagedResponseDto<MediaCardDto> browseMovies(BrowseRequest request) {
        return cacheService.browseMovies(normalizer.normalize(request, MediaType.MOVIE));
    }

    public PagedResponseDto<MediaCardDto> browseTv(BrowseRequest request) {
        return cacheService.browseTv(normalizer.normalize(request, MediaType.TV));
    }

    public List<GenreDto> getMovieGenres() {
        return cacheService.movieGenres();
    }

    public List<GenreDto> getTvGenres() {
        return cacheService.tvGenres();
    }

    public List<GenreDto> movieGenres() {
        return getMovieGenres();
    }

    public List<GenreDto> tvGenres() {
        return getTvGenres();
    }

    public BrowseQuery normalize(BrowseRequest request, MediaType mediaType) {
        return normalizer.normalize(request, mediaType);
    }
}
