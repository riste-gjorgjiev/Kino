package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.api.GenreDto;
import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreListDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BrowseCacheServiceTest {
    @Mock
    private TmdbClient tmdbClient;
    private BrowseCacheService service;

    @BeforeEach
    void setUp() {
        service = new BrowseCacheService(tmdbClient,
                new MediaCardMapper(new ImageUrlBuilder("https://image.tmdb.org/t/p/w500")));
    }

    @Test
    void browseMapsCardsAndCapsTotalPagesAt500() {
        BrowseQuery query = new BrowseQuery(BrowseSource.TRENDING, "week", null, null,
                null, 1, null, null, null, null, null);
        TmdbMovieDto movie = new TmdbMovieDto(550L, "Fight Club", null, "/poster.jpg",
                null, "1999-10-15", 8.4);
        when(tmdbClient.getTrendingMovies("week", 1)).thenReturn(
                new TmdbPagedResponse<>(1, List.of(movie), 9000, 12000));

        PagedResponseDto<MediaCardDto> result = service.browseMovies(query);
        assertEquals(500, result.getTotalPages());
        assertEquals(12000, result.getTotalResults());
        assertEquals(1, result.getItems().size());
        assertEquals("Fight Club", result.getItems().getFirst().getTitle());
    }

    @Test
    void genresAreMappedToPublicDtoAndNullResponseIsEmpty() {
        TmdbGenreDto internal = new TmdbGenreDto();
        internal.setId(28L);
        internal.setName("Action");
        when(tmdbClient.getMovieGenres()).thenReturn(new TmdbGenreListDto(List.of(internal)));
        List<GenreDto> result = service.movieGenres();
        assertEquals(new GenreDto(28L, "Action"), result.getFirst());

        when(tmdbClient.getTvGenres()).thenReturn(null);
        assertTrue(service.tvGenres().isEmpty());
    }
}
