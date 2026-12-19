package mk.ukim.finki.wp.kino.tmdb;

import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreListDto;
import mk.ukim.finki.wp.kino.service.BrowseQuery;
import mk.ukim.finki.wp.kino.service.BrowseSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class TmdbClientBrowseTest {
    private MockRestServiceServer server;
    private TmdbClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new TmdbClient(builder.baseUrl("https://api.themoviedb.org/3").build(),
                "key", "en-US");
    }

    private static BrowseQuery query(BrowseSource source, String sort) {
        return new BrowseQuery(source, null, 28L, 7.5, sort, 2,
                LocalDate.of(2020, 1, 1), LocalDate.of(2029, 12, 31),
                LocalDate.of(2026, 12, 19), LocalDate.of(2026, 12, 26), 50);
    }

    @Test
    void movieDiscoverUsesCanonicalParamsAndMovieDates() {
        server.expect(request -> assertEquals("/3/discover/movie", request.getURI().getPath()))
                .andExpect(queryParam("api_key", "key"))
                .andExpect(queryParam("language", "en-US"))
                .andExpect(queryParam("page", "2"))
                .andExpect(queryParam("sort_by", "vote_average.desc"))
                .andExpect(queryParam("with_genres", "28"))
                .andExpect(queryParam("vote_average.gte", "7.5"))
                .andExpect(queryParam("vote_count.gte", "50"))
                .andExpect(queryParam("primary_release_date.gte", "2020-01-01"))
                .andExpect(queryParam("primary_release_date.lte", "2029-12-31"))
                .andRespond(withSuccess("{\"page\":2,\"results\":[],\"total_pages\":1,\"total_results\":0}",
                        MediaType.APPLICATION_JSON));

        TmdbPagedResponse<TmdbMovieDto> result = client.discoverMovies(
                query(BrowseSource.DISCOVER, "vote_average.desc"));
        assertEquals(2, result.getPage());
        server.verify();
    }

    @Test
    void tvDiscoverUsesFirstAirDateAndOnTheAirDateParams() {
        server.expect(request -> {
                    assertEquals("/3/discover/tv", request.getURI().getPath());
                    assertFalse(request.getURI().getQuery().contains("primary_release_date"));
                })
                .andExpect(queryParam("page", "2"))
                .andExpect(queryParam("sort_by", "first_air_date.asc"))
                .andExpect(queryParam("with_genres", "28"))
                .andExpect(queryParam("vote_average.gte", "7.5"))
                .andExpect(queryParam("vote_count.gte", "50"))
                .andExpect(queryParam("first_air_date.gte", "2020-01-01"))
                .andExpect(queryParam("first_air_date.lte", "2029-12-31"))
                .andExpect(queryParam("air_date.gte", "2026-12-19"))
                .andExpect(queryParam("air_date.lte", "2026-12-26"))
                .andRespond(withSuccess("{\"page\":2,\"results\":[],\"total_pages\":1,\"total_results\":0}",
                        MediaType.APPLICATION_JSON));

        TmdbPagedResponse<TmdbTvDto> result = client.discoverTvShows(
                query(BrowseSource.DISCOVER, "first_air_date.asc"));
        assertNotNull(result);
        server.verify();
    }

    @Test
    void discoverOmitsNullFiltersAndDefaultsSort() {
        BrowseQuery query = new BrowseQuery(BrowseSource.DISCOVER, null, null, null,
                null, 1, null, null, null, null, null);
        server.expect(request -> {
                    assertEquals("/3/discover/movie", request.getURI().getPath());
                    String uri = request.getURI().getQuery();
                    assertFalse(uri.contains("with_genres"));
                    assertFalse(uri.contains("vote_average.gte"));
                    assertFalse(uri.contains("vote_count.gte"));
                    assertFalse(uri.contains("primary_release_date"));
                })
                .andExpect(queryParam("sort_by", "popularity.desc"))
                .andRespond(withSuccess("{\"page\":1,\"results\":[],\"total_pages\":0,\"total_results\":0}",
                        MediaType.APPLICATION_JSON));
        client.discoverMovies(query);
        server.verify();
    }

    @Test
    void discoverDefensivelyCapsPageAndAddsVoteGuardForDirectQueries() {
        BrowseQuery query = new BrowseQuery(BrowseSource.DISCOVER, null, null, null,
                "vote_average.desc", 999, null, null, null, null, null);
        server.expect(request -> assertEquals("/3/discover/movie", request.getURI().getPath()))
                .andExpect(queryParam("page", "500"))
                .andExpect(queryParam("vote_count.gte", "50"))
                .andRespond(withSuccess("{\"page\":500,\"results\":[],\"total_pages\":1,\"total_results\":0}",
                        MediaType.APPLICATION_JSON));
        client.discoverMovies(query);
        server.verify();
    }

    @Test
    void genreEndpointsUsePublicTmdbGenrePaths() {
        server.expect(request -> assertEquals("/3/genre/movie/list", request.getURI().getPath()))
                .andExpect(queryParam("api_key", "key"))
                .andExpect(queryParam("language", "en-US"))
                .andRespond(withSuccess("{\"genres\":[{\"id\":28,\"name\":\"Action\"}]}",
                        MediaType.APPLICATION_JSON));
        server.expect(request -> assertEquals("/3/genre/tv/list", request.getURI().getPath()))
                .andRespond(withSuccess("{\"genres\":[{\"id\":18,\"name\":\"Drama\"}]}",
                        MediaType.APPLICATION_JSON));

        TmdbGenreListDto movies = client.getMovieGenres();
        assertEquals(28L, movies.getGenres().getFirst().getId());
        assertEquals("Action", movies.getGenres().getFirst().getName());
        assertEquals("Drama", client.getTvGenres().getGenres().getFirst().getName());
        server.verify();
    }
}
