package mk.ukim.finki.wp.kino.logs;

import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbTvDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbSeasonDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbEpisodeDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.user.repository.*;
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

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class LogFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository users;
    @Autowired private RefreshTokenRepository refreshTokens;
    @Autowired private ReviewRepository reviews;
    @Autowired private WatchedItemRepository watched;
    @Autowired private RatingRepository ratings;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private WatchlistItemRepository watchlist;
    @Autowired private CacheManager cacheManager;
    @MockitoBean private TmdbClient tmdbClient;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        refreshTokens.deleteAll();
        reviews.deleteAll();
        watched.deleteAll();
        ratings.deleteAll();
        favorites.deleteAll();
        watchlist.deleteAll();
        users.deleteAll();
        reset(tmdbClient);
        cacheManager.getCacheNames().forEach(name -> {
            var cache = cacheManager.getCache(name);
            if (cache != null) cache.clear();
        });
    }

    @Test
    void fullLogThenRewatchAndUnmarkPreservesHistory() throws Exception {
        movie(550, "Fight Club");
        String token = register("alice@example.com");
        mvc.perform(put("/api/watchlist").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":550}
                                """))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/logs").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":550,"watchedOn":"2026-12-18",
                                 "rating":9,"favorite":true,"reviewBody":"  A classic.  "}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal.watched").value(true))
                .andExpect(jsonPath("$.personal.logCount").value(1))
                .andExpect(jsonPath("$.personal.rating").value(9))
                .andExpect(jsonPath("$.personal.favorite").value(true))
                .andExpect(jsonPath("$.personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.removedFromWatchlist").value(true))
                .andExpect(jsonPath("$.diaryEntry.entryType").value("REVIEW"))
                .andExpect(jsonPath("$.diaryEntry.body").value("A classic."));

        mvc.perform(get("/api/watchlist/count").header("Authorization", bearer(token)))
                .andExpect(jsonPath("$.count").value(0));
        mvc.perform(get("/api/watched").header("Authorization", bearer(token))
                        .param("sortBy", "rating"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(1))
                .andExpect(jsonPath("$.items[0].personal.rating").value(9));

        // A dated blank-body rewatch appends WATCH, not another public review or watched marker.
        mvc.perform(post("/api/logs").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":550,"watchedOn":"2026-12-19",
                                 "reviewBody":"   "}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal.watched").value(true))
                .andExpect(jsonPath("$.personal.logCount").value(2))
                .andExpect(jsonPath("$.diaryEntry.entryType").value("WATCH"))
                .andExpect(jsonPath("$.diaryEntry.rewatch").value(true));

        mvc.perform(get("/api/reviews").param("mediaType", "MOVIE").param("tmdbId", "550"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(1))
                .andExpect(jsonPath("$.items", hasSize(1)));
        mvc.perform(get("/api/reviews/recent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        mvc.perform(delete("/api/watched/MOVIE/550").header("Authorization", bearer(token)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/personal").header("Authorization", bearer(token))
                        .param("mediaType", "MOVIE").param("tmdbId", "550"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal.watched").value(false))
                .andExpect(jsonPath("$.personal.logCount").value(2))
                .andExpect(jsonPath("$.personal.rating").value(9))
                .andExpect(jsonPath("$.personal.favorite").value(true));
        mvc.perform(get("/api/reviews/mine").header("Authorization", bearer(token)))
                .andExpect(jsonPath("$.totalResults").value(1));
    }

    @Test
    void directRatingMarksWatchedAndRemovesWatchlist() throws Exception {
        movie(551, "Rated Movie");
        String token = register("rating@example.com");
        mvc.perform(put("/api/watchlist").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":551}
                                """))
                .andExpect(status().isCreated());
        mvc.perform(put("/api/ratings").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":551,"score":8}
                                """))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/personal").header("Authorization", bearer(token))
                        .param("mediaType", "MOVIE").param("tmdbId", "551"))
                .andExpect(jsonPath("$.personal.watched").value(true))
                .andExpect(jsonPath("$.personal.logCount").value(0))
                .andExpect(jsonPath("$.personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.personal.rating").value(8));

        long userId = users.findByEmailIgnoreCase("rating@example.com").orElseThrow().getId();
        var marker = watched.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, mk.ukim.finki.wp.kino.dto.api.MediaItemType.MOVIE, 551L, null, null).orElseThrow();
        marker.setLastWatchedOn(LocalDate.of(2020, 1, 1));
        watched.saveAndFlush(marker);
        mvc.perform(put("/api/ratings").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":551,"score":9}
                                """))
                .andExpect(status().isOk());
        assertEquals(LocalDate.of(2020, 1, 1), watched
                .findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                        userId, mk.ukim.finki.wp.kino.dto.api.MediaItemType.MOVIE, 551L, null, null)
                .orElseThrow().getLastWatchedOn(), "Re-rating must not rewrite the actual watch date");
    }

    @Test
    void directReviewCreationKeepsWatchedRatingAndWatchlistInvariants() throws Exception {
        movie(552, "Reviewed Movie");
        String token = register("review@example.com");
        mvc.perform(put("/api/watchlist").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":552}
                                """))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/reviews").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":552,"body":"Legacy review",
                                 "score":7,"watchedOn":"2026-12-18","rewatch":false}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.entryType").value("REVIEW"));
        mvc.perform(get("/api/personal").header("Authorization", bearer(token))
                        .param("mediaType", "MOVIE").param("tmdbId", "552"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal.watched").value(true))
                .andExpect(jsonPath("$.personal.logCount").value(1))
                .andExpect(jsonPath("$.personal.rating").value(7))
                .andExpect(jsonPath("$.personal.inWatchlist").value(false));
    }

    @Test
    void episodeLogUsesParentShowAndPersonalStateNeverLeaksThroughCache() throws Exception {
        episode(1396, 1, 2, "Breaking Bad", "Episode Two");
        String alice = register("episode-a@example.com");
        String bob = register("episode-b@example.com");
        mvc.perform(post("/api/logs").header("Authorization", bearer(alice))
                        .contentType("application/json").content("""
                                {"mediaType":"EPISODE","tmdbId":1396,"seasonNumber":1,"episodeNumber":2,
                                 "watchedOn":"2026-12-18","rating":10}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.target.mediaType").value("EPISODE"))
                .andExpect(jsonPath("$.target.tmdbId").value(1396))
                .andExpect(jsonPath("$.target.seasonNumber").value(1))
                .andExpect(jsonPath("$.target.episodeNumber").value(2))
                .andExpect(jsonPath("$.personal.watched").value(true));

        mvc.perform(get("/api/tv/1396/seasons/1").header("Authorization", bearer(alice)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.episodes[0].personal.watched").value(true))
                .andExpect(jsonPath("$.episodes[0].personal.rating").value(10));
        mvc.perform(get("/api/tv/1396/seasons/1").header("Authorization", bearer(bob)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.episodes[0].personal.watched").value(false))
                .andExpect(jsonPath("$.episodes[0].personal.logCount").value(0));
        mvc.perform(get("/api/tv/1396/seasons/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.episodes[0].personal").doesNotExist());
    }

    @Test
    void validationAndAuthenticationAreEnforced() throws Exception {
        movie(550, "Fight Club");
        mvc.perform(post("/api/logs").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/watched")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/personal").param("mediaType", "MOVIE").param("tmdbId", "550"))
                .andExpect(status().isUnauthorized());

        String token = register("validation@example.com");
        mvc.perform(post("/api/logs").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":550,"rating":8,"clearRating":true}
                                """))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/logs").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":550,"watchedOn":"2099-01-01"}
                                """))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/logs").header("Authorization", bearer(token))
                        .contentType("application/json").content("""
                                {"mediaType":"EPISODE","tmdbId":1396,"watchedOn":"2026-12-18"}
                                """))
                .andExpect(status().isConflict());
    }

    private void movie(long id, String title) {
        TmdbMovieDetailsDto movie = new TmdbMovieDetailsDto();
        movie.setId(id);
        movie.setTitle(title);
        movie.setReleaseDate("1999-10-15");
        movie.setPosterPath("/movie.jpg");
        movie.setVoteAverage(8.4);
        when(tmdbClient.getMovieDetails(id)).thenReturn(movie);
    }

    private void episode(long showId, int season, int episodeNumber, String show, String episodeName) {
        TmdbTvDetailsDto tv = new TmdbTvDetailsDto();
        tv.setId(showId);
        tv.setName(show);
        tv.setFirstAirDate("2008-01-20");
        tv.setPosterPath("/show.jpg");
        when(tmdbClient.getTvDetails(showId)).thenReturn(tv);
        TmdbEpisodeDto episode = new TmdbEpisodeDto();
        episode.setId(99L);
        episode.setSeasonNumber(season);
        episode.setEpisodeNumber(episodeNumber);
        episode.setName(episodeName);
        episode.setAirDate("2008-01-21");
        episode.setVoteAverage(9.0);
        TmdbSeasonDetailsDto seasonDetails = new TmdbSeasonDetailsDto();
        seasonDetails.setId(77L);
        seasonDetails.setSeasonNumber(season);
        seasonDetails.setEpisodes(List.of(episode));
        when(tmdbClient.getTvSeasonDetails(showId, season)).thenReturn(seasonDetails);
    }

    private String register(String email) throws Exception {
        String body = mvc.perform(post("/api/auth/register").contentType("application/json")
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email, "password", "password123", "displayName", "Test"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("accessToken").asText();
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
