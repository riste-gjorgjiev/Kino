package mk.ukim.finki.wp.kino.personal;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.RefreshTokenRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cache.CacheManager;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collections;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Real security, MVC and H2 flow for private batch personal hydration. */
@SpringBootTest
class PersonalBatchFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private CacheManager cacheManager;
    @Autowired private UserRepository users;
    @Autowired private RefreshTokenRepository refreshTokens;
    @Autowired private WatchlistItemRepository watchlist;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private RatingRepository ratings;
    @Autowired private WatchedItemRepository watched;
    @Autowired private ReviewRepository reviews;

    @MockitoBean private TmdbClient tmdbClient;
    @MockitoBean private MediaSnapshotService snapshotService;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        clean();
    }

    @AfterEach
    void tearDown() {
        clean();
    }

    @Test
    void batchIsPrivateJwtScopedDeduplicatedExactAndIncludesAuthoritativeIds() throws Exception {
        String aliceToken = register("alice@example.com", "Alice");
        register("bob@example.com", "Bob");
        User alice = users.findByEmailIgnoreCase("alice@example.com").orElseThrow();
        User bob = users.findByEmailIgnoreCase("bob@example.com").orElseThrow();

        WatchlistItem movieWatchlist = watchlist.saveAndFlush(watchlist(alice, MediaItemType.MOVIE, 550L, null, null));
        FavoriteItem movieFavorite = favorites.saveAndFlush(favorite(alice, MediaItemType.MOVIE, 550L, null, null));
        Rating movieRating = ratings.saveAndFlush(rating(alice, MediaItemType.MOVIE, 550L, null, null, 8));
        watched.saveAndFlush(watched(alice, MediaItemType.MOVIE, 550L, null, null));
        reviews.saveAndFlush(review(alice, MediaItemType.MOVIE, 550L, null, null, ReviewEntryType.REVIEW));
        reviews.saveAndFlush(review(alice, MediaItemType.MOVIE, 550L, null, null, ReviewEntryType.WATCH));

        Rating episodeRating = ratings.saveAndFlush(rating(alice, MediaItemType.EPISODE, 1396L, 1, 2, 9));
        reviews.saveAndFlush(review(alice, MediaItemType.EPISODE, 1396L, 1, 2, ReviewEntryType.WATCH));
        // Same show id, but a different episode: none of these rows may leak into S1E2 or the TV target.
        watchlist.saveAndFlush(watchlist(alice, MediaItemType.EPISODE, 1396L, 1, 9));
        favorites.saveAndFlush(favorite(alice, MediaItemType.EPISODE, 1396L, 1, 9));
        ratings.saveAndFlush(rating(alice, MediaItemType.EPISODE, 1396L, 1, 9, 1));
        // Another viewer's movie rows must never affect Alice's response.
        watchlist.saveAndFlush(watchlist(bob, MediaItemType.MOVIE, 550L, null, null));
        favorites.saveAndFlush(favorite(bob, MediaItemType.MOVIE, 550L, null, null));
        ratings.saveAndFlush(rating(bob, MediaItemType.MOVIE, 550L, null, null, 10));

        String request = """
                {"targets":[
                  {"mediaType":"MOVIE","tmdbId":550,"seasonNumber":null,"episodeNumber":null},
                  {"mediaType":"MOVIE","tmdbId":550,"seasonNumber":null,"episodeNumber":null},
                  {"mediaType":"TV","tmdbId":1396,"seasonNumber":null,"episodeNumber":null},
                  {"mediaType":"EPISODE","tmdbId":1396,"seasonNumber":1,"episodeNumber":2}
                ]}
                """;
        mvc.perform(post("/api/personal/batch").contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/personal/batch")
                        .header("Authorization", bearer(aliceToken))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(3))
                .andExpect(jsonPath("$.items[0].target.mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.items[0].target.tmdbId").value(550))
                .andExpect(jsonPath("$.items[0].target.seasonNumber").hasJsonPath())
                .andExpect(jsonPath("$.items[0].target.episodeNumber").hasJsonPath())
                .andExpect(jsonPath("$.items[0].personal.inWatchlist").value(true))
                .andExpect(jsonPath("$.items[0].personal.favorite").value(true))
                .andExpect(jsonPath("$.items[0].personal.rating").value(8))
                .andExpect(jsonPath("$.items[0].personal.watched").value(true))
                .andExpect(jsonPath("$.items[0].personal.logCount").value(2))
                .andExpect(jsonPath("$.items[0].watchlistItemId").value(movieWatchlist.getId()))
                .andExpect(jsonPath("$.items[0].favoriteItemId").value(movieFavorite.getId()))
                .andExpect(jsonPath("$.items[0].ratingId").value(movieRating.getId()))
                .andExpect(jsonPath("$.items[1].target.mediaType").value("TV"))
                .andExpect(jsonPath("$.items[1].personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.items[1].personal.favorite").value(false))
                .andExpect(jsonPath("$.items[1].personal.rating").hasJsonPath())
                .andExpect(jsonPath("$.items[1].personal.rating").value(nullValue()))
                .andExpect(jsonPath("$.items[1].personal.watched").value(false))
                .andExpect(jsonPath("$.items[1].personal.logCount").value(0))
                .andExpect(jsonPath("$.items[1].watchlistItemId").hasJsonPath())
                .andExpect(jsonPath("$.items[1].watchlistItemId").value(nullValue()))
                .andExpect(jsonPath("$.items[1].favoriteItemId").hasJsonPath())
                .andExpect(jsonPath("$.items[1].favoriteItemId").value(nullValue()))
                .andExpect(jsonPath("$.items[1].ratingId").hasJsonPath())
                .andExpect(jsonPath("$.items[1].ratingId").value(nullValue()))
                .andExpect(jsonPath("$.items[2].target.mediaType").value("EPISODE"))
                .andExpect(jsonPath("$.items[2].target.seasonNumber").value(1))
                .andExpect(jsonPath("$.items[2].target.episodeNumber").value(2))
                .andExpect(jsonPath("$.items[2].personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.items[2].personal.favorite").value(false))
                .andExpect(jsonPath("$.items[2].personal.rating").value(9))
                .andExpect(jsonPath("$.items[2].personal.watched").value(false))
                .andExpect(jsonPath("$.items[2].personal.logCount").value(1))
                .andExpect(jsonPath("$.items[2].watchlistItemId").value(nullValue()))
                .andExpect(jsonPath("$.items[2].favoriteItemId").value(nullValue()))
                .andExpect(jsonPath("$.items[2].ratingId").value(episodeRating.getId()));
        verifyNoInteractions(tmdbClient, snapshotService);
    }

    @Test
    void batchValidationUsesTheRealServiceAndNeverResolvesSnapshots() throws Exception {
        String token = register("validation@example.com", "Validation");
        String fiftyOne = String.join(",", Collections.nCopies(51,
                "{\"mediaType\":\"MOVIE\",\"tmdbId\":550}"));

        assertBadRequest(token, "{\"targets\":[]}");
        assertBadRequest(token, "{\"targets\":[" + fiftyOne + "]}");
        assertBadRequest(token, "{\"targets\":[{\"mediaType\":\"MOVIE\",\"tmdbId\":0}]}");
        assertBadRequestMessage(token, "{\"targets\":[{\"mediaType\":\"MOVIE\",\"tmdbId\":550,\"seasonNumber\":1}]}",
                "seasonNumber and episodeNumber are only valid for EPISODE targets");
        assertBadRequestMessage(token, "{\"targets\":[{\"mediaType\":\"EPISODE\",\"tmdbId\":1396,\"episodeNumber\":2}]}",
                "EPISODE targets require both seasonNumber and episodeNumber");
        assertBadRequest(token, "{\"targets\":[{\"mediaType\":\"EPISODE\",\"tmdbId\":1396," +
                "\"seasonNumber\":-1,\"episodeNumber\":2}]}");
        assertBadRequest(token, "{\"targets\":[{\"mediaType\":\"EPISODE\",\"tmdbId\":1396," +
                "\"seasonNumber\":0,\"episodeNumber\":0}]}");
        verifyNoInteractions(tmdbClient, snapshotService);
    }

    @Test
    void batchAcceptsSeasonZeroForSpecials() throws Exception {
        String token = register("specials@example.com", "Specials");
        String request = "{\"targets\":[{\"mediaType\":\"EPISODE\",\"tmdbId\":1396," +
                "\"seasonNumber\":0,\"episodeNumber\":1}]}";

        mvc.perform(post("/api/personal/batch").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].target.mediaType").value("EPISODE"))
                .andExpect(jsonPath("$.items[0].target.tmdbId").value(1396))
                .andExpect(jsonPath("$.items[0].target.seasonNumber").value(0))
                .andExpect(jsonPath("$.items[0].target.episodeNumber").value(1))
                .andExpect(jsonPath("$.items[0].personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.items[0].personal.favorite").value(false))
                .andExpect(jsonPath("$.items[0].personal.rating").value(nullValue()))
                .andExpect(jsonPath("$.items[0].personal.watched").value(false))
                .andExpect(jsonPath("$.items[0].personal.logCount").value(0))
                .andExpect(jsonPath("$.items[0].watchlistItemId").value(nullValue()))
                .andExpect(jsonPath("$.items[0].favoriteItemId").value(nullValue()))
                .andExpect(jsonPath("$.items[0].ratingId").value(nullValue()));
        verifyNoInteractions(tmdbClient, snapshotService);
    }

    @Test
    void batchReadsFreshStateInsteadOfCachingAnEarlierDefault() throws Exception {
        String token = register("fresh@example.com", "Fresh");
        User user = users.findByEmailIgnoreCase("fresh@example.com").orElseThrow();
        String request = "{\"targets\":[{\"mediaType\":\"TV\",\"tmdbId\":1396}]}";

        mvc.perform(post("/api/personal/batch").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.items[0].watchlistItemId").value(nullValue()));
        WatchlistItem saved = watchlist.saveAndFlush(watchlist(user, MediaItemType.TV, 1396L, null, null));
        mvc.perform(post("/api/personal/batch").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].personal.inWatchlist").value(true))
                .andExpect(jsonPath("$.items[0].watchlistItemId").value(saved.getId()));
        verifyNoInteractions(tmdbClient, snapshotService);
    }

    private void assertBadRequest(String token, String body) throws Exception {
        mvc.perform(post("/api/personal/batch").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.path").value("/api/personal/batch"));
    }

    private void assertBadRequestMessage(String token, String body, String message) throws Exception {
        mvc.perform(post("/api/personal/batch").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.message").value(message))
                .andExpect(jsonPath("$.path").value("/api/personal/batch"));
    }

    private void clean() {
        refreshTokens.deleteAll();
        reviews.deleteAll();
        watched.deleteAll();
        ratings.deleteAll();
        favorites.deleteAll();
        watchlist.deleteAll();
        users.deleteAll();
        reset(tmdbClient, snapshotService);
        cacheManager.getCacheNames().forEach(name -> {
            var cache = cacheManager.getCache(name);
            if (cache != null) cache.clear();
        });
    }

    private String register(String email, String displayName) throws Exception {
        String body = mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"password123\"," +
                                "\"displayName\":\"" + displayName + "\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("accessToken").asText();
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private static WatchlistItem watchlist(User user, MediaItemType type, Long tmdbId,
                                           Integer season, Integer episode) {
        WatchlistItem item = new WatchlistItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Title");
        return item;
    }

    private static FavoriteItem favorite(User user, MediaItemType type, Long tmdbId,
                                         Integer season, Integer episode) {
        FavoriteItem item = new FavoriteItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Title");
        return item;
    }

    private static Rating rating(User user, MediaItemType type, Long tmdbId,
                                 Integer season, Integer episode, int score) {
        Rating item = new Rating();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setScore(score);
        item.setTitle("Title");
        return item;
    }

    private static WatchedItem watched(User user, MediaItemType type, Long tmdbId,
                                       Integer season, Integer episode) {
        WatchedItem item = new WatchedItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setLastWatchedOn(LocalDate.of(2026, 12, 1));
        item.setTitle("Title");
        return item;
    }

    private static Review review(User user, MediaItemType type, Long tmdbId,
                                 Integer season, Integer episode, ReviewEntryType entryType) {
        Review item = new Review();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setEntryType(entryType);
        item.setBody(entryType == ReviewEntryType.REVIEW ? "Review" : "");
        item.setWatchedOn(LocalDate.of(2026, 12, 1));
        item.setCreatedAt(Instant.parse("2026-12-01T00:00:00Z"));
        return item;
    }
}
