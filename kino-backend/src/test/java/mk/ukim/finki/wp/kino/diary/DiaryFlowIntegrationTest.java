package mk.ukim.finki.wp.kino.diary;

import mk.ukim.finki.wp.kino.auth.service.JwtService;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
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
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.is;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Real security filter chain, MVC, repositories and H2 for the private diary. */
@SpringBootTest
class DiaryFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private ReviewRepository reviews;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private RatingRepository ratings;
    @Autowired private WatchedItemRepository watched;
    @Autowired private WatchlistItemRepository watchlist;
    @Autowired private ProfilePinnedFavoriteRepository pins;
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
    void diaryIsPrivateDatedExactAndHistoricalWhileMineAndPublicFeedsStayReviewOnly() throws Exception {
        User alice = user("alice-diary@example.com", "Alice");
        User bob = user("bob-diary@example.com", "Bob");
        String aliceToken = token(alice);
        String bobToken = token(bob);
        Instant tie = Instant.parse("2026-05-02T10:00:00Z");

        Review january = saveReview(alice, MediaItemType.MOVIE, 550, null, null, ReviewEntryType.REVIEW,
                LocalDate.of(2026, 1, 1), Instant.parse("2026-01-01T10:00:00Z"), 9);
        Review december = saveReview(alice, MediaItemType.MOVIE, 550, null, null, ReviewEntryType.WATCH,
                LocalDate.of(2026, 12, 31), Instant.parse("2026-12-31T10:00:00Z"), null);
        Review previousYear = saveReview(alice, MediaItemType.MOVIE, 550, null, null, ReviewEntryType.REVIEW,
                LocalDate.of(2025, 12, 31), Instant.parse("2025-12-31T10:00:00Z"), 7);
        Review nextYear = saveReview(alice, MediaItemType.MOVIE, 550, null, null, ReviewEntryType.WATCH,
                LocalDate.of(2027, 1, 1), Instant.parse("2027-01-01T10:00:00Z"), null);
        Review tv = saveReview(alice, MediaItemType.TV, 1396, null, null, ReviewEntryType.REVIEW,
                LocalDate.of(2026, 5, 1), Instant.parse("2026-05-01T10:00:00Z"), 8);
        Review episode2 = saveReview(alice, MediaItemType.EPISODE, 1396, 1, 2, ReviewEntryType.WATCH,
                LocalDate.of(2026, 5, 2), tie, null);
        Review episode3 = saveReview(alice, MediaItemType.EPISODE, 1396, 1, 3, ReviewEntryType.WATCH,
                LocalDate.of(2026, 5, 2), tie, null);
        Review unliked = saveReview(alice, MediaItemType.MOVIE, 554, null, null, ReviewEntryType.REVIEW,
                LocalDate.of(2026, 2, 1), Instant.parse("2026-02-01T10:00:00Z"), 6);
        Review bobReview = saveReview(bob, MediaItemType.MOVIE, 553, null, null, ReviewEntryType.REVIEW,
                LocalDate.of(2026, 4, 1), Instant.parse("2026-04-01T10:00:00Z"), 10);

        favorite(alice, MediaItemType.MOVIE, 550, null, null);
        favorite(alice, MediaItemType.TV, 1396, null, null);
        favorite(alice, MediaItemType.EPISODE, 1396, 1, 2);
        favorite(bob, MediaItemType.MOVIE, 554, null, null); // must not leak into Alice's liked flag
        rating(alice, MediaItemType.MOVIE, 550, null, null, 1); // current rating differs from history

        mvc.perform(get("/api/diary").param("year", "2026"))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/diary").header("Authorization", bearer(aliceToken)).param("year", "2026"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.totalResults").value(6))
                .andExpect(jsonPath("$.items.length()").value(6))
                .andExpect(jsonPath("$.items[0].id").value(december.getId()))
                .andExpect(jsonPath("$.items[0].entryType").value("WATCH"))
                .andExpect(jsonPath("$.items[0].liked").value(true))
                .andExpect(jsonPath("$.items[1].id").value(episode3.getId()))
                .andExpect(jsonPath("$.items[1].episodeNumber").value(3))
                .andExpect(jsonPath("$.items[1].liked").value(false))
                .andExpect(jsonPath("$.items[2].id").value(episode2.getId()))
                .andExpect(jsonPath("$.items[2].episodeNumber").value(2))
                .andExpect(jsonPath("$.items[2].liked").value(true))
                .andExpect(jsonPath("$.items[3].id").value(tv.getId()))
                .andExpect(jsonPath("$.items[3].itemType").value("TV"))
                .andExpect(jsonPath("$.items[4].id").value(unliked.getId()))
                .andExpect(jsonPath("$.items[4].liked").value(false))
                .andExpect(jsonPath("$.items[5].id").value(january.getId()))
                .andExpect(jsonPath("$.items[5].score").value(9))
                .andExpect(jsonPath("$.items[5].ratingStars").value(4.5))
                .andExpect(jsonPath("$.items[5].title").value("Stored 550"))
                .andExpect(jsonPath("$.items[5].releaseYear").value(1999));

        mvc.perform(get("/api/diary").header("Authorization", bearer(aliceToken)).param("year", "2025"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(1))
                .andExpect(jsonPath("$.items[0].id").value(previousYear.getId()));
        mvc.perform(get("/api/diary").header("Authorization", bearer(aliceToken)).param("year", "2027"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(1))
                .andExpect(jsonPath("$.items[0].id").value(nextYear.getId()));

        mvc.perform(get("/api/diary").header("Authorization", bearer(aliceToken))
                        .param("year", "2026").param("mediaType", "TV"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(1))
                .andExpect(jsonPath("$.items[0].id").value(tv.getId()));
        mvc.perform(get("/api/diary").header("Authorization", bearer(aliceToken))
                        .param("year", "2026").param("mediaType", "EPISODE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(2))
                .andExpect(jsonPath("$.items[0].id").value(episode3.getId()))
                .andExpect(jsonPath("$.items[1].id").value(episode2.getId()));
        mvc.perform(get("/api/diary").header("Authorization", bearer(aliceToken))
                        .param("year", "2026").param("mediaType", "MOVIE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(3));

        mvc.perform(get("/api/diary").header("Authorization", bearer(bobToken)).param("year", "2026"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(1))
                .andExpect(jsonPath("$.items[0].id").value(bobReview.getId()));

        // /mine keeps its existing route and REVIEW-only semantics.
        mvc.perform(get("/api/reviews/mine").header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(4))
                .andExpect(jsonPath("$.items[*].entryType", everyItem(is("REVIEW"))));
        // Public title feeds likewise exclude every private WATCH row.
        mvc.perform(get("/api/reviews").param("mediaType", "MOVIE").param("tmdbId", "550"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(2))
                .andExpect(jsonPath("$.items[*].entryType", everyItem(is("REVIEW"))));
    }

    @Test
    void exactTiesHaveStableIdDescPaginationWithoutOverlap() throws Exception {
        User alice = user("pages-diary@example.com", "Pages");
        String token = token(alice);
        Instant created = Instant.parse("2026-06-01T10:00:00Z");
        LocalDate watchedOn = LocalDate.of(2026, 6, 1);
        List<Review> saved = new ArrayList<>();
        for (int i = 0; i < 25; i++) {
            saved.add(saveReview(alice, MediaItemType.MOVIE, 600 + i, null, null,
                    ReviewEntryType.WATCH, watchedOn, created, null));
        }

        mvc.perform(get("/api/diary").header("Authorization", bearer(token)).param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(25))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.items.length()").value(20))
                .andExpect(jsonPath("$.items[0].id").value(saved.get(24).getId()))
                .andExpect(jsonPath("$.items[19].id").value(saved.get(5).getId()));
        mvc.perform(get("/api/diary").header("Authorization", bearer(token)).param("page", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(5))
                .andExpect(jsonPath("$.items[0].id").value(saved.get(4).getId()))
                .andExpect(jsonPath("$.items[4].id").value(saved.get(0).getId()));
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

    private Review saveReview(User user, MediaItemType type, long tmdbId, Integer season, Integer episode,
                              ReviewEntryType entryType, LocalDate watchedOn, Instant createdAt, Integer score) {
        Review review = new Review();
        review.setUser(user);
        review.setItemType(type);
        review.setTmdbId(tmdbId);
        review.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        review.setSeasonNumber(season);
        review.setEpisodeNumber(episode);
        review.setEntryType(entryType);
        review.setBody(entryType == ReviewEntryType.REVIEW ? "historical body" : "");
        review.setScore(score);
        review.setWatchedOn(watchedOn);
        review.setCreatedAt(createdAt);
        review.setUpdatedAt(createdAt);
        review.setTitle("Stored " + tmdbId);
        review.setSubtitle(type == MediaItemType.EPISODE ? "S" + season + "E" + episode : null);
        review.setPosterUrl("/stored-" + tmdbId + ".jpg");
        review.setReleaseDate(LocalDate.of(1999, 10, 15));
        return reviews.saveAndFlush(review);
    }

    private void favorite(User user, MediaItemType type, long tmdbId, Integer season, Integer episode) {
        FavoriteItem item = new FavoriteItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        item.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Favorite " + tmdbId);
        favorites.saveAndFlush(item);
    }

    private void rating(User user, MediaItemType type, long tmdbId, Integer season, Integer episode, int score) {
        Rating rating = new Rating();
        rating.setUser(user);
        rating.setItemType(type);
        rating.setTmdbId(tmdbId);
        rating.setParentTmdbId(type == MediaItemType.EPISODE ? tmdbId : null);
        rating.setSeasonNumber(season);
        rating.setEpisodeNumber(episode);
        rating.setScore(score);
        rating.setTitle("Rating " + tmdbId);
        ratings.saveAndFlush(rating);
    }
}
