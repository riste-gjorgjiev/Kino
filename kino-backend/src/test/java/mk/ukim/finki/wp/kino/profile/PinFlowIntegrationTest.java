package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.auth.service.JwtService;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.User;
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

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class PinFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private ProfilePinnedFavoriteRepository pins;
    @Autowired private ReviewRepository reviews;
    @Autowired private RatingRepository ratings;
    @Autowired private WatchedItemRepository watched;
    @Autowired private WatchlistItemRepository watchlist;
    @Autowired private RefreshTokenRepository refreshTokens;
    @Autowired private JwtService jwtService;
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
    void privatePinRoutesSupportReplacementConflictAndIdempotentUnpin() throws Exception {
        User alice = users.saveAndFlush(new User("alice-pins@example.com", "hash", "Alice"));
        User bob = users.saveAndFlush(new User("bob-pins@example.com", "hash", "Bob"));
        FavoriteItem first = favorite(alice, MediaItemType.MOVIE, 550, null, null, "First");
        FavoriteItem replacement = favorite(alice, MediaItemType.MOVIE, 551, null, null, "Replacement");
        FavoriteItem episode = favorite(alice, MediaItemType.EPISODE, 1396, 1, 2, "Episode");
        FavoriteItem foreign = favorite(bob, MediaItemType.MOVIE, 552, null, null, "Foreign");
        String token = token(alice);

        mvc.perform(put("/api/profile/favorites/1").contentType("application/json")
                        .content("{\"favoriteItemId\":" + first.getId() + "}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/profile/favorites/1"))
                .andExpect(status().isUnauthorized());

        mvc.perform(put("/api/profile/favorites/1").header("Authorization", bearer(token))
                        .contentType("application/json").content("{\"favoriteItemId\":" + episode.getId() + "}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/profile/favorites/1").header("Authorization", bearer(token))
                        .contentType("application/json").content("{\"favoriteItemId\":" + foreign.getId() + "}"))
                .andExpect(status().isForbidden());

        mvc.perform(put("/api/profile/favorites/1").header("Authorization", bearer(token))
                        .contentType("application/json").content("{\"favoriteItemId\":" + first.getId() + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slotPosition").value(1))
                .andExpect(jsonPath("$.favoriteItemId").value(first.getId()))
                .andExpect(jsonPath("$.title").value("First"));
        mvc.perform(get("/api/profile/summary").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pinnedFavorites.length()").value(4))
                .andExpect(jsonPath("$.pinnedFavorites[0].favoriteItemId").value(first.getId()))
                .andExpect(jsonPath("$.pinnedFavorites[1].slotPosition").value(2));

        mvc.perform(put("/api/profile/favorites/2").header("Authorization", bearer(token))
                        .contentType("application/json").content("{\"favoriteItemId\":" + first.getId() + "}"))
                .andExpect(status().isConflict());
        mvc.perform(put("/api/profile/favorites/1").header("Authorization", bearer(token))
                        .contentType("application/json").content("{\"favoriteItemId\":" + replacement.getId() + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favoriteItemId").value(replacement.getId()))
                .andExpect(jsonPath("$.title").value("Replacement"));
        assertEquals(1, pins.count());
        assertEquals(replacement.getId(), pins.findByUserIdAndSlotPosition(alice.getId(), 1)
                .orElseThrow().getFavoriteItem().getId());

        mvc.perform(delete("/api/profile/favorites/1").header("Authorization", bearer(token)))
                .andExpect(status().isNoContent());
        mvc.perform(delete("/api/profile/favorites/1").header("Authorization", bearer(token)))
                .andExpect(status().isNoContent());
        assertEquals(0, pins.count());
        assertTrue(favorites.findById(replacement.getId()).isPresent(), "unpin must never unlike");
    }

    @Test
    void removingLikeThroughFavoriteRouteAlsoRemovesPin() throws Exception {
        User alice = users.saveAndFlush(new User("unlike-pins@example.com", "hash", "Alice"));
        FavoriteItem favorite = favorite(alice, MediaItemType.TV, 1396, null, null, "Liked show");
        String token = token(alice);
        mvc.perform(put("/api/profile/favorites/3").header("Authorization", bearer(token))
                        .contentType("application/json").content("{\"favoriteItemId\":" + favorite.getId() + "}"))
                .andExpect(status().isOk());
        assertEquals(1, pins.count());

        mvc.perform(delete("/api/favorites/" + favorite.getId()).header("Authorization", bearer(token)))
                .andExpect(status().isNoContent());

        assertEquals(0, pins.count());
        assertEquals(0, favorites.count());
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

    private FavoriteItem favorite(User user, MediaItemType type, long tmdbId,
                                  Integer season, Integer episode, String title) {
        FavoriteItem item = new FavoriteItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle(title);
        item.setPosterUrl("/" + tmdbId + ".jpg");
        return favorites.saveAndFlush(item);
    }

    private String token(User user) {
        return jwtService.issue(user, Instant.now()).token();
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
