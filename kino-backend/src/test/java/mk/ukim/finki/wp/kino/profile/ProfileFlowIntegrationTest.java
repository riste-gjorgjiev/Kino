package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.auth.service.JwtService;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.ProfilePinnedFavoriteRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.RefreshTokenRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class ProfileFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private WatchlistItemRepository watchlist;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private RatingRepository ratings;
    @Autowired private ReviewRepository reviews;
    @Autowired private WatchedItemRepository watched;
    @Autowired private ProfilePinnedFavoriteRepository pins;
    @Autowired private RefreshTokenRepository refreshTokens;
    @Autowired private JwtService jwtService;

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
    void summaryUsesCurrentRatingsAndDistinctFullTargetYearUnion() throws Exception {
        int year = LocalDate.now(Clock.systemUTC()).getYear();
        LocalDate thisYear = LocalDate.of(year, 6, 1);
        LocalDate previousYear = LocalDate.of(year - 1, 12, 31);
        User alice = users.saveAndFlush(new User("alice-summary@example.com", "hash", "Alice"));
        User bob = users.saveAndFlush(new User("bob-summary@example.com", "hash", "Bob"));

        watchlist(alice, MediaItemType.MOVIE, 100, null, null);
        favorite(alice, MediaItemType.MOVIE, 100, null, null);
        favorite(alice, MediaItemType.TV, 200, null, null);
        rating(alice, MediaItemType.MOVIE, 550, null, null, 9);
        rating(alice, MediaItemType.EPISODE, 1396, 1, 1, 10);
        rating(bob, MediaItemType.MOVIE, 999, null, null, 1);

        marker(alice, MediaItemType.MOVIE, 500, null, null, thisYear); // marker only
        marker(alice, MediaItemType.MOVIE, 550, null, null, previousYear); // current-year review below
        marker(alice, MediaItemType.EPISODE, 1396, 1, 1, thisYear);
        marker(alice, MediaItemType.MOVIE, 551, null, null, thisYear);
        marker(alice, MediaItemType.MOVIE, 552, null, null, previousYear); // previous-year only
        marker(bob, MediaItemType.MOVIE, 999, null, null, thisYear);

        review(alice, MediaItemType.MOVIE, 550, null, null, ReviewEntryType.REVIEW, thisYear);
        review(alice, MediaItemType.EPISODE, 1396, 1, 1, ReviewEntryType.REVIEW, thisYear);
        review(alice, MediaItemType.EPISODE, 1396, 1, 2, ReviewEntryType.WATCH, thisYear); // unmarked
        review(alice, MediaItemType.TV, 1396, null, null, ReviewEntryType.REVIEW, thisYear); // unmarked parent
        review(alice, MediaItemType.MOVIE, 551, null, null, ReviewEntryType.REVIEW, thisYear);
        review(alice, MediaItemType.MOVIE, 551, null, null, ReviewEntryType.WATCH, thisYear); // rewatch dedupe
        review(alice, MediaItemType.MOVIE, 552, null, null, ReviewEntryType.REVIEW, previousYear);
        review(bob, MediaItemType.MOVIE, 999, null, null, ReviewEntryType.REVIEW, thisYear);

        String token = jwtService.issue(alice, Instant.now()).token();
        mvc.perform(get("/api/profile/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchlistCount").value(1))
                .andExpect(jsonPath("$.likesCount").value(2))
                .andExpect(jsonPath("$.ratingsCount").value(2))
                .andExpect(jsonPath("$.reviewsCount").value(5))
                .andExpect(jsonPath("$.watchedCount").value(5))
                // 500, 550, 551, parent TV, S1E1 and S1E2; previous-year 552 and Bob excluded.
                .andExpect(jsonPath("$.watchedThisYearCount").value(6))
                .andExpect(jsonPath("$.averageStars").value(4.8))
                .andExpect(jsonPath("$.ratingDistribution['1']").value(0))
                .andExpect(jsonPath("$.ratingDistribution['9']").value(1))
                .andExpect(jsonPath("$.ratingDistribution['10']").value(1))
                .andExpect(jsonPath("$.pinnedFavorites.length()").value(4));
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

    private void watchlist(User user, MediaItemType type, long tmdbId, Integer season, Integer episode) {
        WatchlistItem item = new WatchlistItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Watchlist");
        watchlist.saveAndFlush(item);
    }

    private void favorite(User user, MediaItemType type, long tmdbId, Integer season, Integer episode) {
        FavoriteItem item = new FavoriteItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Favorite");
        favorites.saveAndFlush(item);
    }

    private void rating(User user, MediaItemType type, long tmdbId, Integer season, Integer episode, int score) {
        Rating item = new Rating();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setScore(score);
        item.setTitle("Rating");
        ratings.saveAndFlush(item);
    }

    private void marker(User user, MediaItemType type, long tmdbId, Integer season, Integer episode,
                        LocalDate date) {
        WatchedItem item = new WatchedItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Watched");
        item.setLastWatchedOn(date);
        watched.saveAndFlush(item);
    }

    private void review(User user, MediaItemType type, long tmdbId, Integer season, Integer episode,
                        ReviewEntryType entryType, LocalDate date) {
        Review item = new Review();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setEntryType(entryType);
        item.setBody(entryType == ReviewEntryType.REVIEW ? "review" : "");
        item.setWatchedOn(date);
        item.setTitle("Review");
        reviews.saveAndFlush(item);
    }
}
