package mk.ukim.finki.wp.kino.home;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreditsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCrewDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.RefreshTokenRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Home contracts through the real security chain, cache, repositories and H2. */
@SpringBootTest
class HomeFlowIntegrationTest {

    @Autowired
    private WebApplicationContext context;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private CacheManager cacheManager;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RatingRepository ratingRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private FavoriteItemRepository favoriteItemRepository;
    @Autowired
    private WatchlistItemRepository watchlistItemRepository;
    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @MockitoBean
    private TmdbClient tmdbClient;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        cleanState();
    }

    @AfterEach
    void tearDown() {
        cleanState();
    }

    private void cleanState() {
        reviewRepository.deleteAll();
        ratingRepository.deleteAll();
        favoriteItemRepository.deleteAll();
        watchlistItemRepository.deleteAll();
        refreshTokenRepository.deleteAll();
        userRepository.deleteAll();
        reset(tmdbClient);
        cacheManager.getCacheNames().forEach(name -> {
            Cache cache = cacheManager.getCache(name);
            if (cache != null) {
                cache.clear();
            }
        });
        Objects.requireNonNull(cacheManager.getCache("homeLanding")).clear();
    }

    @Test
    void landingIsPublicAndSecondCallUsesTheCompleteCachedResponse() throws Exception {
        TmdbMovieDto movie = new TmdbMovieDto(550L, "Fight Club", null, "/fight.jpg",
                "/trending-backdrop.jpg", "1999-10-15", 8.4);
        TmdbTvDto tv = new TmdbTvDto(1396L, "Breaking Bad", null, "/breaking.jpg",
                "/breaking-backdrop.jpg", "2008-01-20", 8.9);
        when(tmdbClient.getTrendingMovies("day", 1))
                .thenReturn(new TmdbPagedResponse<>(1, List.of(movie), 1, 1));
        when(tmdbClient.getTrendingTvShows("day", 1))
                .thenReturn(new TmdbPagedResponse<>(1, List.of(tv), 1, 1));
        TmdbMovieDetailsDto details = new TmdbMovieDetailsDto();
        details.setBackdropPath("/backdrop.jpg");
        details.setTagline("Mischief. Mayhem. Soap.");
        when(tmdbClient.getMovieDetails(550L)).thenReturn(details);
        TmdbCreditsDto credits = new TmdbCreditsDto();
        credits.setCrew(List.of(crew("David Fincher", "Director"), crew("David Fincher", "Director")));
        when(tmdbClient.getMovieCredits(550L)).thenReturn(credits);

        mockMvc.perform(get("/api/home/landing"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hero.id").value(550))
                .andExpect(jsonPath("$.hero.mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.hero.title").value("Fight Club"))
                .andExpect(jsonPath("$.hero.releaseYear").value(1999))
                .andExpect(jsonPath("$.hero.backdropUrl")
                        .value("https://image.tmdb.org/t/p/w500/backdrop.jpg"))
                .andExpect(jsonPath("$.hero.tagline").value("Mischief. Mayhem. Soap."))
                .andExpect(jsonPath("$.hero.directors[0]").value("David Fincher"))
                .andExpect(jsonPath("$.hero.directors.length()").value(1))
                .andExpect(jsonPath("$.popular.length()").value(2))
                .andExpect(jsonPath("$.popular[0].id").value(550))
                .andExpect(jsonPath("$.popular[0].mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.popular[1].id").value(1396))
                .andExpect(jsonPath("$.popular[1].mediaType").value("TV"));

        mockMvc.perform(get("/api/home/landing"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hero.id").value(550))
                .andExpect(jsonPath("$.popular.length()").value(2));

        verify(tmdbClient, times(1)).getTrendingMovies("day", 1);
        verify(tmdbClient, times(1)).getTrendingTvShows("day", 1);
        verify(tmdbClient, times(1)).getMovieDetails(550L);
        verify(tmdbClient, times(1)).getMovieCredits(550L);
    }

    @Test
    void landingPermitIsExactAndActivityRequiresAuthentication() throws Exception {
        mockMvc.perform(get("/api/home/activity"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/home/landing/extra"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/home/landing"))
                .andExpect(status().isUnauthorized());

        String alice = register("alice@example.com");
        mockMvc.perform(get("/api/home/activity").header("Authorization", "Bearer " + alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$.length()").value(0))
                .andExpect(jsonPath("$.items").doesNotExist());
    }

    @Test
    void activityIsUserScopedAndNotCached() throws Exception {
        String aliceToken = register("alice@example.com");
        String bobToken = register("bob@example.com");
        User alice = userRepository.findByEmailIgnoreCase("alice@example.com").orElseThrow();
        User bob = userRepository.findByEmailIgnoreCase("bob@example.com").orElseThrow();

        // An empty first response must not be cached and hide the subsequently saved rating.
        mockMvc.perform(get("/api/home/activity").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        ratingRepository.saveAndFlush(rating(alice, 550L, 9, "Alice movie",
                "2026-01-02T00:00:00Z"));
        ratingRepository.saveAndFlush(rating(bob, 601L, 6, "Bob movie",
                "2026-01-03T00:00:00Z"));

        mockMvc.perform(get("/api/home/activity").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].itemType").value("MOVIE"))
                .andExpect(jsonPath("$[0].mediaType").value("MOVIE"))
                .andExpect(jsonPath("$[0].tmdbId").value(550))
                .andExpect(jsonPath("$[0].detailId").value(550))
                .andExpect(jsonPath("$[0].title").value("Alice movie"))
                .andExpect(jsonPath("$[0].subtitle").value(nullValue()))
                .andExpect(jsonPath("$[0].posterUrl").value("/alice-550.jpg"))
                .andExpect(jsonPath("$[0].releaseDate").value("2020-01-01"))
                .andExpect(jsonPath("$[0].activityType").value("RATING"))
                .andExpect(jsonPath("$[0].activityAt").value("2026-01-02T00:00:00Z"))
                .andExpect(jsonPath("$[0].score").value(9))
                .andExpect(jsonPath("$[0].seasonNumber").value(nullValue()))
                .andExpect(jsonPath("$[0].episodeNumber").value(nullValue()));

        mockMvc.perform(get("/api/home/activity").header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].tmdbId").value(601))
                .andExpect(jsonPath("$[0].title").value("Bob movie"))
                .andExpect(jsonPath("$[0].score").value(6));
        verifyNoInteractions(tmdbClient);
    }

    @Test
    void reviewActivityUsesCreatedAtAndDerivesTheLatestNonNullScore() throws Exception {
        String token = register("alice@example.com");
        User alice = userRepository.findByEmailIgnoreCase("alice@example.com").orElseThrow();
        Rating currentRating = rating(alice, 550L, 7, "Fight Club", "2026-01-08T00:00:00Z");
        ratingRepository.saveAndFlush(currentRating);
        reviewRepository.saveAndFlush(review(alice, 1L, null,
                "2026-01-10T00:00:00Z", LocalDate.of(2000, 1, 1)));
        reviewRepository.saveAndFlush(review(alice, 2L, 9,
                "2026-01-09T00:00:00Z", LocalDate.of(2035, 1, 1)));

        mockMvc.perform(get("/api/home/activity").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].activityType").value("REVIEW"))
                .andExpect(jsonPath("$[0].activityAt").value("2026-01-10T00:00:00Z"))
                .andExpect(jsonPath("$[0].score").value(9))
                .andExpect(jsonPath("$[0].title").value("Fight Club"))
                .andExpect(jsonPath("$[0].tmdbId").value(550));
    }

    private String register(String email) throws Exception {
        String body = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "password123",
                                "displayName", "Test"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("accessToken").asText();
    }

    private static Rating rating(User user, long tmdbId, int score, String title, String updatedAt) {
        Rating rating = new Rating();
        rating.setUser(user);
        rating.setItemType(MediaItemType.MOVIE);
        rating.setTmdbId(tmdbId);
        rating.setScore(score);
        rating.setTitle(title);
        rating.setPosterUrl("/alice-" + tmdbId + ".jpg");
        rating.setReleaseDate(LocalDate.of(2020, 1, 1));
        rating.setCreatedAt(Instant.parse(updatedAt));
        rating.setUpdatedAt(Instant.parse(updatedAt));
        return rating;
    }

    private static Review review(User user, long id, Integer score, String createdAt, LocalDate watchedOn) {
        Review review = new Review();
        review.setUser(user);
        review.setItemType(MediaItemType.MOVIE);
        review.setTmdbId(550L);
        review.setScore(score);
        review.setBody("Review " + id);
        review.setWatchedOn(watchedOn);
        review.setCreatedAt(Instant.parse(createdAt));
        review.setUpdatedAt(Instant.parse(createdAt));
        return review;
    }

    private static TmdbCrewDto crew(String name, String job) {
        TmdbCrewDto crew = new TmdbCrewDto();
        crew.setName(name);
        crew.setJob(job);
        return crew;
    }
}
