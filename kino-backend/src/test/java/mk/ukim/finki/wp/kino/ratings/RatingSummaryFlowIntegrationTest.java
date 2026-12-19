package mk.ukim.finki.wp.kino.ratings;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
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
import org.springframework.cache.CacheManager;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.LocalDate;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Real MVC/security/JPA flow for public exact-target aggregates and reviews. */
@SpringBootTest
class RatingSummaryFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private CacheManager cacheManager;
    @Autowired private UserRepository users;
    @Autowired private RefreshTokenRepository refreshTokens;
    @Autowired private RatingRepository ratings;
    @Autowired private ReviewRepository reviews;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private WatchedItemRepository watched;
    @Autowired private WatchlistItemRepository watchlist;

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
    void publicSummaryUsesRatingsAndDiaryEventsNotWatchedMarkersAndReviewsStayReviewOnly() throws Exception {
        register("alice@example.com", "Alice");
        register("bob@example.com", "Bob");
        User alice = users.findByEmailIgnoreCase("alice@example.com").orElseThrow();
        User bob = users.findByEmailIgnoreCase("bob@example.com").orElseThrow();
        ratings.saveAndFlush(rating(alice, MediaItemType.MOVIE, 550L, null, null, 8));
        ratings.saveAndFlush(rating(bob, MediaItemType.MOVIE, 550L, null, null, 9));
        ratings.saveAndFlush(rating(alice, MediaItemType.MOVIE, 551L, null, null, 1));

        Review aliceReview = review(alice, MediaItemType.MOVIE, 550L, null, null,
                ReviewEntryType.REVIEW, 9, "Alice body", LocalDate.of(2026, 12, 18),
                Instant.parse("2026-12-18T10:15:30Z"));
        Review watch = review(alice, MediaItemType.MOVIE, 550L, null, null,
                ReviewEntryType.WATCH, null, "", LocalDate.of(2026, 12, 19),
                Instant.parse("2026-12-19T10:15:30Z"));
        Review bobReview = review(bob, MediaItemType.MOVIE, 550L, null, null,
                ReviewEntryType.REVIEW, null, "Bob body", LocalDate.of(2026, 12, 17),
                Instant.parse("2026-12-17T10:15:30Z"));
        bobReview.setRewatch(true);
        reviews.saveAndFlush(aliceReview);
        reviews.saveAndFlush(watch);
        reviews.saveAndFlush(bobReview);
        watched.saveAndFlush(watched(alice, MediaItemType.MOVIE, 550L, null, null));
        favorites.saveAndFlush(favorite(alice, MediaItemType.MOVIE, 550L, null, null));
        favorites.saveAndFlush(favorite(bob, MediaItemType.MOVIE, 550L, null, null));

        mvc.perform(get("/api/ratings/MOVIE/550/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageStars").value(4.3))
                .andExpect(jsonPath("$.totalRatings").value(2))
                .andExpect(jsonPath("$.totalWatches").value(3))
                .andExpect(jsonPath("$.totalLikes").value(2))
                .andExpect(jsonPath("$.distribution['1']").value(0))
                .andExpect(jsonPath("$.distribution['8']").value(1))
                .andExpect(jsonPath("$.distribution['9']").value(1))
                .andExpect(jsonPath("$.distribution['10']").value(0));

        mvc.perform(get("/api/reviews").param("mediaType", "MOVIE").param("tmdbId", "550"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(2))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].authorDisplayName").value("Alice"))
                .andExpect(jsonPath("$.items[0].body").value("Alice body"))
                .andExpect(jsonPath("$.items[0].score").value(9))
                .andExpect(jsonPath("$.items[0].ratingStars").value(4.5))
                .andExpect(jsonPath("$.items[0].watchedOn").value("2026-12-18"))
                .andExpect(jsonPath("$.items[0].rewatch").value(false))
                .andExpect(jsonPath("$.items[0].createdAt").value("2026-12-18T10:15:30Z"))
                .andExpect(jsonPath("$.items[1].authorDisplayName").value("Bob"))
                .andExpect(jsonPath("$.items[1].score").hasJsonPath())
                .andExpect(jsonPath("$.items[1].score").value(nullValue()))
                .andExpect(jsonPath("$.items[1].ratingStars").hasJsonPath())
                .andExpect(jsonPath("$.items[1].ratingStars").value(nullValue()))
                .andExpect(jsonPath("$.items[1].rewatch").value(true));
        verifyNoInteractions(tmdbClient);
    }

    @Test
    void tvSummaryExcludesEveryEpisodeRatingFavoriteAndDiaryEntry() throws Exception {
        register("tv@example.com", "TV User");
        User user = users.findByEmailIgnoreCase("tv@example.com").orElseThrow();
        ratings.saveAndFlush(rating(user, MediaItemType.TV, 1396L, null, null, 6));
        ratings.saveAndFlush(rating(user, MediaItemType.EPISODE, 1396L, 1, 2, 10));
        reviews.saveAndFlush(review(user, MediaItemType.TV, 1396L, null, null,
                ReviewEntryType.REVIEW, null, "Show review", LocalDate.of(2026, 12, 1), Instant.now()));
        reviews.saveAndFlush(review(user, MediaItemType.TV, 1396L, null, null,
                ReviewEntryType.WATCH, null, "", LocalDate.of(2026, 12, 2), Instant.now()));
        reviews.saveAndFlush(review(user, MediaItemType.EPISODE, 1396L, 1, 2,
                ReviewEntryType.REVIEW, 10, "Episode review", LocalDate.of(2026, 12, 3), Instant.now()));
        reviews.saveAndFlush(review(user, MediaItemType.EPISODE, 1396L, 1, 2,
                ReviewEntryType.WATCH, null, "", LocalDate.of(2026, 12, 4), Instant.now()));
        reviews.saveAndFlush(review(user, MediaItemType.EPISODE, 1396L, 1, 3,
                ReviewEntryType.WATCH, null, "", LocalDate.of(2026, 12, 5), Instant.now()));
        favorites.saveAndFlush(favorite(user, MediaItemType.TV, 1396L, null, null));
        favorites.saveAndFlush(favorite(user, MediaItemType.EPISODE, 1396L, 1, 2));
        watched.saveAndFlush(watched(user, MediaItemType.EPISODE, 1396L, 1, 2));

        mvc.perform(get("/api/ratings/TV/1396/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageStars").value(3.0))
                .andExpect(jsonPath("$.totalRatings").value(1))
                .andExpect(jsonPath("$.totalWatches").value(2))
                .andExpect(jsonPath("$.totalLikes").value(1))
                .andExpect(jsonPath("$.distribution['6']").value(1))
                .andExpect(jsonPath("$.distribution['10']").value(0));
        verifyNoInteractions(tmdbClient);
    }

    @Test
    void unknownIdsAreEmptyAndOnlyTheExactSummaryGetIsPublic() throws Exception {
        mvc.perform(get("/api/ratings/MOVIE/999999/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageStars").hasJsonPath())
                .andExpect(jsonPath("$.averageStars").value(nullValue()))
                .andExpect(jsonPath("$.totalRatings").value(0))
                .andExpect(jsonPath("$.totalWatches").value(0))
                .andExpect(jsonPath("$.totalLikes").value(0))
                .andExpect(jsonPath("$.distribution['1']").value(0))
                .andExpect(jsonPath("$.distribution['10']").value(0));
        mvc.perform(get("/api/ratings/MOVIE/0/summary")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/ratings/EPISODE/1396/summary")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/ratings/PERSON/550/summary")).andExpect(status().isBadRequest());

        mvc.perform(get("/api/ratings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/ratings/count")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/ratings/MOVIE/550/summary/extra")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/ratings/MOVIE/550/summary")).andExpect(status().isUnauthorized());

        String token = register("private@example.com", "Private");
        mvc.perform(get("/api/ratings").header("Authorization", bearer(token)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/ratings/count").header("Authorization", bearer(token)))
                .andExpect(status().isOk());
        verifyNoInteractions(tmdbClient);
    }

    @Test
    void summaryIsNotCachedAfterARatingChanges() throws Exception {
        register("cache@example.com", "Cache");
        User user = users.findByEmailIgnoreCase("cache@example.com").orElseThrow();
        Rating rating = ratings.saveAndFlush(rating(user, MediaItemType.MOVIE, 550L, null, null, 8));

        mvc.perform(get("/api/ratings/MOVIE/550/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageStars").value(4.0));
        rating.setScore(10);
        ratings.saveAndFlush(rating);
        mvc.perform(get("/api/ratings/MOVIE/550/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageStars").value(5.0))
                .andExpect(jsonPath("$.distribution['8']").value(0))
                .andExpect(jsonPath("$.distribution['10']").value(1));
    }

    private void clean() {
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

    private static Rating rating(User user, MediaItemType type, Long tmdbId,
                                 Integer season, Integer episode, int score) {
        Rating rating = new Rating();
        rating.setUser(user);
        rating.setItemType(type);
        rating.setTmdbId(tmdbId);
        rating.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        rating.setSeasonNumber(season);
        rating.setEpisodeNumber(episode);
        rating.setScore(score);
        rating.setTitle("Title");
        return rating;
    }

    private static Review review(User user, MediaItemType type, Long tmdbId, Integer season,
                                 Integer episode, ReviewEntryType entryType, Integer score,
                                 String body, LocalDate watchedOn, Instant createdAt) {
        Review review = new Review();
        review.setUser(user);
        review.setItemType(type);
        review.setTmdbId(tmdbId);
        review.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        review.setSeasonNumber(season);
        review.setEpisodeNumber(episode);
        review.setEntryType(entryType);
        review.setScore(score);
        review.setBody(body);
        review.setWatchedOn(watchedOn);
        review.setCreatedAt(createdAt);
        return review;
    }

    private static FavoriteItem favorite(User user, MediaItemType type, Long tmdbId,
                                         Integer season, Integer episode) {
        FavoriteItem favorite = new FavoriteItem();
        favorite.setUser(user);
        favorite.setItemType(type);
        favorite.setTmdbId(tmdbId);
        favorite.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        favorite.setSeasonNumber(season);
        favorite.setEpisodeNumber(episode);
        favorite.setTitle("Title");
        return favorite;
    }

    private static WatchedItem watched(User user, MediaItemType type, Long tmdbId,
                                       Integer season, Integer episode) {
        WatchedItem watched = new WatchedItem();
        watched.setUser(user);
        watched.setItemType(type);
        watched.setTmdbId(tmdbId);
        watched.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        watched.setSeasonNumber(season);
        watched.setEpisodeNumber(episode);
        watched.setLastWatchedOn(LocalDate.of(2026, 12, 1));
        watched.setTitle("Title");
        return watched;
    }
}
