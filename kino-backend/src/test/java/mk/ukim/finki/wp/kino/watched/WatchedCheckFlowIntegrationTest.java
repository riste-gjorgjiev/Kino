package mk.ukim.finki.wp.kino.watched;

import mk.ukim.finki.wp.kino.auth.service.JwtService;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.ProfilePinnedFavoriteRepository;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.time.LocalDate;
import java.util.stream.Collectors;
import java.util.stream.LongStream;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Real security filter chain, MVC, repositories and H2 for the lightweight private check. */
@SpringBootTest
class WatchedCheckFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private WatchedItemRepository watched;
    @Autowired private ReviewRepository reviews;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private RatingRepository ratings;
    @Autowired private WatchlistItemRepository watchlist;
    @Autowired private ProfilePinnedFavoriteRepository pins;
    @Autowired private RefreshTokenRepository refreshTokens;
    @Autowired private JwtService jwtService;
    @MockitoBean private MediaSnapshotService snapshotService;
    @MockitoBean private TmdbClient tmdbClient;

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
    void anonymousIsUnauthorizedAndSuccessIsSortedDistinctNoStoreWithoutTmdb() throws Exception {
        User alice = user("alice-check@example.com", "Alice");
        marker(alice, MediaItemType.MOVIE, 551, null, null);
        marker(alice, MediaItemType.MOVIE, 550, null, null);
        marker(alice, MediaItemType.MOVIE, 550, null, null); // legacy duplicate: query must still distinct
        String token = token(alice);
        String body = "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[551,550,553]}";

        mvc.perform(post("/api/watched/check")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/watched/check").header("Authorization", bearer(token))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.watchedTmdbIds.length()").value(2))
                .andExpect(jsonPath("$.watchedTmdbIds[0]").value(550))
                .andExpect(jsonPath("$.watchedTmdbIds[1]").value(551));

        verifyNoInteractions(snapshotService, tmdbClient);
    }

    @Test
    void checkIsUserAndMediaTypeScopedAndIncludesOnlyParentMarkers() throws Exception {
        User alice = user("alice-scope-check@example.com", "Alice");
        User bob = user("bob-scope-check@example.com", "Bob");
        String aliceToken = token(alice);
        String bobToken = token(bob);

        marker(alice, MediaItemType.MOVIE, 550, null, null);
        marker(bob, MediaItemType.MOVIE, 551, null, null);
        marker(alice, MediaItemType.TV, 551, null, null);
        marker(alice, MediaItemType.TV, 1396, null, null); // parent show: included
        marker(alice, MediaItemType.EPISODE, 1396, 1, 1); // episode: excluded
        marker(alice, MediaItemType.TV, 1397, 1, null); // non-parent season-shaped row: excluded
        marker(alice, MediaItemType.TV, 1398, 1, 1); // non-parent episode-shaped row: excluded
        reviewWithoutMarker(alice, MediaItemType.MOVIE, 554);

        mvc.perform(post("/api/watched/check").header("Authorization", bearer(aliceToken))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"MOVIE\",\"tmdbIds\":[550,551,554]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchedTmdbIds.length()").value(1))
                .andExpect(jsonPath("$.watchedTmdbIds[0]").value(550));

        // Numeric id 550 is Alice's MOVIE, not her TV; id 551 is her TV, not Bob's MOVIE leaking across users.
        mvc.perform(post("/api/watched/check").header("Authorization", bearer(aliceToken))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"TV\",\"tmdbIds\":[550,551]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mediaType").value("TV"))
                .andExpect(jsonPath("$.watchedTmdbIds.length()").value(1))
                .andExpect(jsonPath("$.watchedTmdbIds[0]").value(551));

        mvc.perform(post("/api/watched/check").header("Authorization", bearer(bobToken))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"MOVIE\",\"tmdbIds\":[550,551]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchedTmdbIds.length()").value(1))
                .andExpect(jsonPath("$.watchedTmdbIds[0]").value(551));

        mvc.perform(post("/api/watched/check").header("Authorization", bearer(aliceToken))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"TV\",\"tmdbIds\":[1396,1397,1398]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchedTmdbIds.length()").value(1))
                .andExpect(jsonPath("$.watchedTmdbIds[0]").value(1396));

        verifyNoInteractions(snapshotService, tmdbClient);
    }

    @Test
    void unmarkIsReflectedByTheNextCheck() throws Exception {
        User alice = user("alice-unmark-check@example.com", "Alice");
        marker(alice, MediaItemType.MOVIE, 555, null, null);
        String token = token(alice);
        String body = "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[555]}";

        mvc.perform(post("/api/watched/check").header("Authorization", bearer(token))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchedTmdbIds[0]").value(555));

        mvc.perform(delete("/api/watched/MOVIE/555").header("Authorization", bearer(token)))
                .andExpect(status().isNoContent());

        mvc.perform(post("/api/watched/check").header("Authorization", bearer(token))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchedTmdbIds").isEmpty());

        verifyNoInteractions(snapshotService, tmdbClient);
    }

    @Test
    void invalidInputsReturn400AndFiveHundredDistinctIdsAreAccepted() throws Exception {
        User alice = user("alice-validation-check@example.com", "Alice");
        String token = token(alice);
        String tooManyIds = LongStream.rangeClosed(1, 501).boxed()
                .map(String::valueOf).collect(Collectors.joining(","));
        String fiveHundredIds = LongStream.rangeClosed(1, 500).boxed()
                .map(String::valueOf).collect(Collectors.joining(","));
        String[] invalidBodies = {
                "{\"mediaType\":null,\"tmdbIds\":[550]}",
                "{\"mediaType\":\"EPISODE\",\"tmdbIds\":[550]}",
                "{\"mediaType\":\"PERSON\",\"tmdbIds\":[550]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":null}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[" + tooManyIds + "]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[-550]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[0]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[550,null]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[550,550]}"
        };

        for (String body : invalidBodies) {
            mvc.perform(post("/api/watched/check").header("Authorization", bearer(token))
                            .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }

        mvc.perform(post("/api/watched/check").header("Authorization", bearer(token))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"MOVIE\",\"tmdbIds\":[" + fiveHundredIds + "]}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.watchedTmdbIds").isEmpty());

        verifyNoInteractions(snapshotService, tmdbClient);
    }

    private void clean() {
        pins.deleteAll();
        reviews.deleteAll();
        ratings.deleteAll();
        watched.deleteAll();
        watchlist.deleteAll();
        favorites.deleteAll();
        refreshTokens.deleteAll();
        users.deleteAll();
    }

    private User user(String email, String name) {
        return users.saveAndFlush(new User(email, "hash", name));
    }

    private String token(User user) {
        return jwtService.issue(user, Instant.now()).token();
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private void marker(User user, MediaItemType type, long tmdbId, Integer season, Integer episode) {
        WatchedItem item = new WatchedItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Watched " + tmdbId);
        item.setLastWatchedOn(LocalDate.of(2026, 1, 1));
        watched.saveAndFlush(item);
    }

    private void reviewWithoutMarker(User user, MediaItemType type, long tmdbId) {
        Review review = new Review();
        review.setUser(user);
        review.setItemType(type);
        review.setTmdbId(tmdbId);
        review.setEntryType(ReviewEntryType.WATCH);
        review.setBody("");
        review.setWatchedOn(LocalDate.of(2026, 1, 1));
        review.setTitle("Diary only " + tmdbId);
        reviews.saveAndFlush(review);
    }
}
