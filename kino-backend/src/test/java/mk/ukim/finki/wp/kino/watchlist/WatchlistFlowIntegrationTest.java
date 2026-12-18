package mk.ukim.finki.wp.kino.watchlist;

import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cache.CacheManager;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

import java.util.Map;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Watchlist lifecycle through the real security chain: two accounts, ownership
 * isolation, idempotent saves and the personal-state flag on details.
 */
@SpringBootTest
class WatchlistFlowIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private WatchlistItemRepository watchlistItemRepository;

    @Autowired
    private mk.ukim.finki.wp.kino.user.repository.RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private CacheManager cacheManager;

    @MockitoBean
    private TmdbClient tmdbClient;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        refreshTokenRepository.deleteAll();
        watchlistItemRepository.deleteAll();
        userRepository.deleteAll();
        reset(tmdbClient);
        cacheManager.getCacheNames().forEach(name -> {
            var cache = cacheManager.getCache(name);
            if (cache != null) cache.clear();
        });
    }

    @Test
    void saveListAndRemoveAcrossTwoAccounts() throws Exception {
        stubSnapshots();
        String alice = register("alice@example.com");
        String bob = register("bob@example.com");

        // New movie → 201.
        String created = mockMvc.perform(put("/api/watchlist").header("Authorization", "Bearer " + alice)
                        .contentType("application/json")
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Fight Club"))
                .andExpect(jsonPath("$.mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.detailId").value(550))
                .andReturn().getResponse().getContentAsString();
        long itemId = objectMapper.readTree(created).get("id").asLong();

        // Same again → 200, same row.
        mockMvc.perform(put("/api/watchlist").header("Authorization", "Bearer " + alice)
                        .contentType("application/json")
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(itemId));

        // An episode of the same show id is a separate entry.
        mockMvc.perform(put("/api/watchlist").header("Authorization", "Bearer " + alice)
                        .contentType("application/json")
                        .content("""
                                {"mediaType":"EPISODE","tmdbId":550,"seasonNumber":1,"episodeNumber":2}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.subtitle").value("S1E2"))
                .andExpect(jsonPath("$.seasonNumber").value(1));

        // Listing sees both, newest first.
        mockMvc.perform(get("/api/watchlist").header("Authorization", "Bearer " + alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(2))
                .andExpect(jsonPath("$.items[0].itemType").value("EPISODE"));

        mockMvc.perform(get("/api/watchlist").param("itemType", "MOVIE").header("Authorization", "Bearer " + alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(1));

        mockMvc.perform(get("/api/watchlist").param("sortBy", "title").param("sortOrder", "asc")
                        .header("Authorization", "Bearer " + alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(2));

        // The count is the saved total, not just the current page.
        mockMvc.perform(get("/api/watchlist/count").header("Authorization", "Bearer " + alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(2));

        // Bob sees nothing of Alice's and cannot delete her row.
        mockMvc.perform(get("/api/watchlist").header("Authorization", "Bearer " + bob))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(0));
        mockMvc.perform(get("/api/watchlist/count").header("Authorization", "Bearer " + bob))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(0));
        mockMvc.perform(delete("/api/watchlist/" + itemId).header("Authorization", "Bearer " + bob))
                .andExpect(status().isNotFound());

        // Alice removes hers, then a second delete is 404.
        mockMvc.perform(delete("/api/watchlist/" + itemId).header("Authorization", "Bearer " + alice))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/watchlist/" + itemId).header("Authorization", "Bearer " + alice))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/watchlist/count").header("Authorization", "Bearer " + alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(1));
    }

    @Test
    void detailsExposePersonalStateToSignedInUsersOnly() throws Exception {
        stubSnapshots();
        var movie = new mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto();
        movie.setId(550L);
        movie.setTitle("Fight Club");
        when(tmdbClient.getMovieDetails(550L)).thenReturn(movie);
        when(tmdbClient.getMovieCredits(550L)).thenReturn(null);
        when(tmdbClient.getMovieVideos(550L)).thenReturn(null);

        String alice = register("alice@example.com");

        mockMvc.perform(get("/api/movies/550").header("Authorization", "Bearer " + alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal.inWatchlist").value(false));

        mockMvc.perform(put("/api/watchlist").header("Authorization", "Bearer " + alice)
                        .contentType("application/json")
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550}
                                """))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/movies/550").header("Authorization", "Bearer " + alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal.inWatchlist").value(true));
    }

    @Test
    void anonymousCallersGet401OnWatchlist() throws Exception {
        mockMvc.perform(get("/api/watchlist")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/watchlist/count")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/watchlist").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void savingAnUnknownEpisodeReturns404() throws Exception {
        when(tmdbClient.getTvDetails(9L)).thenReturn(new mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbTvDetailsDto());
        when(tmdbClient.getTvSeasonDetails(9L, 1)).thenReturn(null);
        String alice = register("alice@example.com");

        mockMvc.perform(put("/api/watchlist").header("Authorization", "Bearer " + alice)
                        .contentType("application/json")
                        .content("""
                                {"mediaType":"EPISODE","tmdbId":9,"seasonNumber":1,"episodeNumber":1}
                                """))
                .andExpect(status().isNotFound());
    }

    private void stubSnapshots() {
        when(tmdbClient.getMovieDetails(eq(550L))).thenReturn(movie("Fight Club", "1999-10-15", "/f.jpg"));
        when(tmdbClient.getTvDetails(eq(550L))).thenReturn(tv("Fight Club Show", "/t.jpg"));

        var season = new mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbSeasonDetailsDto();
        var episode = new mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbEpisodeDto();
        episode.setEpisodeNumber(2);
        episode.setName("Episode Two");
        episode.setAirDate("2001-01-02");
        season.setEpisodes(java.util.List.of(episode));
        when(tmdbClient.getTvSeasonDetails(eq(550L), eq(1))).thenReturn(season);
    }

    private mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto movie(String title, String date, String poster) {
        var movie = new mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto();
        movie.setTitle(title);
        movie.setReleaseDate(date);
        movie.setPosterPath(poster);
        movie.setVoteAverage(8.4);
        return movie;
    }

    private mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbTvDetailsDto tv(String name, String poster) {
        var tv = new mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbTvDetailsDto();
        tv.setName(name);
        tv.setPosterPath(poster);
        tv.setFirstAirDate("2000-01-01");
        return tv;
    }

    private String register(String email) throws Exception {
        String body = mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/api/auth/register")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "password123",
                                "displayName", "Test"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("accessToken").asText();
    }
}
