package mk.ukim.finki.wp.kino.watched;

import mk.ukim.finki.wp.kino.auth.service.JwtService;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.personal.PersonalStateService;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.Rating;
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
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class WatchedFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository users;
    @Autowired private WatchedItemRepository watched;
    @Autowired private ReviewRepository reviews;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private RatingRepository ratings;
    @Autowired private WatchlistItemRepository watchlist;
    @Autowired private ProfilePinnedFavoriteRepository pins;
    @Autowired private RefreshTokenRepository refreshTokens;
    @Autowired private JwtService jwtService;
    @MockitoSpyBean private PersonalStateService personalStateService;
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
    void hasReviewIsExactReviewOnlyAndPersonalStateUsesOneBatch() throws Exception {
        User alice = users.saveAndFlush(new User("alice-watched@example.com", "hash", "Alice"));
        User bob = users.saveAndFlush(new User("bob-watched@example.com", "hash", "Bob"));
        marker(alice, MediaItemType.MOVIE, 550, null, null);
        marker(alice, MediaItemType.MOVIE, 551, null, null);
        marker(alice, MediaItemType.TV, 1396, null, null);
        marker(alice, MediaItemType.EPISODE, 1396, 1, 2);
        marker(alice, MediaItemType.EPISODE, 1396, 1, 3);
        marker(alice, MediaItemType.MOVIE, 552, null, null);
        review(alice, MediaItemType.MOVIE, 550, null, null, ReviewEntryType.REVIEW);
        review(alice, MediaItemType.MOVIE, 551, null, null, ReviewEntryType.WATCH);
        review(alice, MediaItemType.TV, 1396, null, null, ReviewEntryType.REVIEW);
        review(alice, MediaItemType.EPISODE, 1396, 1, 2, ReviewEntryType.REVIEW);
        review(alice, MediaItemType.EPISODE, 1396, 1, 3, ReviewEntryType.WATCH);
        review(bob, MediaItemType.MOVIE, 552, null, null, ReviewEntryType.REVIEW);
        rating(alice, MediaItemType.MOVIE, 550, null, null, 9);
        favorite(alice, MediaItemType.TV, 1396, null, null);
        favorite(alice, MediaItemType.EPISODE, 1396, 1, 2);
        String token = jwtService.issue(alice, Instant.now()).token();

        String response = mvc.perform(get("/api/watched").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(6))
                .andReturn().getResponse().getContentAsString();

        Map<String, JsonNode> items = new HashMap<>();
        for (JsonNode item : objectMapper.readTree(response).get("items")) {
            items.put(key(item.get("itemType").asText(), item.get("tmdbId").asLong(),
                    nullable(item.get("seasonNumber")), nullable(item.get("episodeNumber"))), item);
        }
        assertTrue(items.get(key("MOVIE", 550, null, null)).get("hasReview").asBoolean());
        assertFalse(items.get(key("MOVIE", 551, null, null)).get("hasReview").asBoolean(),
                "a WATCH/logCount is not a textual review");
        assertTrue(items.get(key("TV", 1396, null, null)).get("hasReview").asBoolean());
        assertTrue(items.get(key("EPISODE", 1396, "1", "2")).get("hasReview").asBoolean());
        assertFalse(items.get(key("EPISODE", 1396, "1", "3")).get("hasReview").asBoolean(),
                "parent TV and sibling episode reviews must not leak");
        assertFalse(items.get(key("MOVIE", 552, null, null)).get("hasReview").asBoolean(),
                "another user's review must not leak");
        assertEquals(9, items.get(key("MOVIE", 550, null, null)).get("personal").get("rating").asInt());
        assertTrue(items.get(key("EPISODE", 1396, "1", "2")).get("personal").get("favorite").asBoolean());
        assertFalse(items.get(key("EPISODE", 1396, "1", "3")).get("personal").get("favorite").asBoolean());

        verify(personalStateService, times(1)).batch(eq(alice.getId()), anyList());
        verify(personalStateService, never()).get(any(), any());
        verifyNoInteractions(snapshotService);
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

    private void review(User user, MediaItemType type, long tmdbId, Integer season, Integer episode,
                        ReviewEntryType entryType) {
        Review review = new Review();
        review.setUser(user);
        review.setItemType(type);
        review.setTmdbId(tmdbId);
        review.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        review.setSeasonNumber(season);
        review.setEpisodeNumber(episode);
        review.setEntryType(entryType);
        review.setBody(entryType == ReviewEntryType.REVIEW ? "review" : "");
        review.setWatchedOn(LocalDate.of(2026, 1, 1));
        review.setTitle("Review " + tmdbId);
        reviews.saveAndFlush(review);
    }

    private void rating(User user, MediaItemType type, long tmdbId, Integer season, Integer episode, int score) {
        Rating rating = new Rating();
        rating.setUser(user);
        rating.setItemType(type);
        rating.setTmdbId(tmdbId);
        rating.setSeasonNumber(season);
        rating.setEpisodeNumber(episode);
        rating.setScore(score);
        rating.setTitle("Rating");
        ratings.saveAndFlush(rating);
    }

    private void favorite(User user, MediaItemType type, long tmdbId, Integer season, Integer episode) {
        FavoriteItem item = new FavoriteItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Favorite");
        favorites.saveAndFlush(item);
    }

    private static String key(String type, long tmdbId, String season, String episode) {
        return type + ":" + tmdbId + ":" + season + ":" + episode;
    }

    private static String nullable(JsonNode node) {
        return node == null || node.isNull() ? null : node.asText();
    }
}
