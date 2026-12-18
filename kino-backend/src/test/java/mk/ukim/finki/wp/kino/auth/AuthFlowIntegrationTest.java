package mk.ukim.finki.wp.kino.auth;

import mk.ukim.finki.wp.kino.user.repository.RefreshTokenRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.util.TestDataFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end auth contract through the real security chain and JWT filter.
 * Runs on the hermetic H2 datasource.
 */
@SpringBootTest
class AuthFlowIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository watchlistItemRepository;

    @Autowired
    private org.springframework.cache.CacheManager cacheManager;

    @MockitoBean
    private TmdbClient tmdbClient;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        watchlistItemRepository.deleteAll();
        refreshTokenRepository.deleteAll();
        userRepository.deleteAll();
        java.util.Objects.requireNonNull(cacheManager.getCache("popularMovies")).clear();
    }

    @Test
    void register_returns201WithTokensAndUser() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"New.User@Example.COM","password":"password123","displayName":"New User"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.expiresInSeconds").value(900))
                .andExpect(jsonPath("$.user.email").value("new.user@example.com"))
                .andExpect(jsonPath("$.user.displayName").value("New User"))
                .andExpect(jsonPath("$.user.role").value("USER"))
                .andExpect(jsonPath("$.user.password").doesNotExist())
                .andExpect(jsonPath("$.user.passwordHash").doesNotExist());
    }

    @Test
    void register_withInvalidPayload_returnsFieldErrors() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"not-an-email","password":"short","displayName":"x"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Validation failed"))
                .andExpect(jsonPath("$.fieldErrors[*].field").value(
                        org.hamcrest.Matchers.containsInAnyOrder("email", "password", "displayName")));
    }

    @Test
    void register_withDuplicateEmail_returns409() throws Exception {
        register("dup@example.com", "password123");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"DUP@example.com","password":"password123","displayName":"Other"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void login_success_thenMe_returnsCurrentUser() throws Exception {
        register("me@example.com", "password123");

        String body = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"ME@example.com","password":"password123"}
                                """))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String accessToken = objectMapper.readTree(body).get("accessToken").asText();

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("me@example.com"))
                .andExpect(jsonPath("$.displayName").value("Me"));
    }

    @Test
    void login_withWrongPassword_returns401GenericMessage() throws Exception {
        register("wrong@example.com", "password123");

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"wrong@example.com","password":"not-the-password"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));
    }

    @Test
    void privateApiWithoutToken_returns401Json() throws Exception {
        mockMvc.perform(get("/api/reviews/mine"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message").value("Authentication required"))
                .andExpect(jsonPath("$.path").value("/api/reviews/mine"));
    }

    @Test
    void publicMediaApiWithoutToken_isAllowed() throws Exception {
        when(tmdbClient.getPopularMovies(anyInt())).thenReturn(new TmdbPagedResponse<>(1, List.of(), 1, 0));

        mockMvc.perform(get("/api/movies/popular"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1));
    }

    @Test
    void mediaApiWithToken_isAllowed() throws Exception {
        when(tmdbClient.getPopularMovies(anyInt())).thenReturn(new TmdbPagedResponse<>(1, List.of(), 1, 0));

        String accessToken = accessTokenFor(registered("reader@example.com"));

        mockMvc.perform(get("/api/movies/popular").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1));
    }

    @Test
    void mediaApiWithGarbageToken_treatedAsAnonymous() throws Exception {
        when(tmdbClient.getPopularMovies(anyInt())).thenReturn(new TmdbPagedResponse<>(1, List.of(), 1, 0));

        mockMvc.perform(get("/api/movies/popular").header("Authorization", "Bearer garbage"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1));
    }

    @Test
    void publicTvSearchAndPersonGets_withoutToken_areAllowed() throws Exception {
        long seasonsTvId = 9301L;
        when(tmdbClient.getTvDetails(seasonsTvId)).thenReturn(TestDataFactory.createTvDetails());
        mockMvc.perform(get("/api/tv/{id}/seasons", seasonsTvId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].seasonNumber").value(0));

        long episodesTvId = 9302L;
        when(tmdbClient.getTvSeasonDetails(episodesTvId, 1)).thenReturn(
                TestDataFactory.createSeasonDetails(1, List.of(
                        TestDataFactory.createEpisode(1, 1, "Pilot", "/pilot.jpg"))));
        mockMvc.perform(get("/api/tv/{id}/seasons/1/episodes", episodesTvId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Pilot"));

        when(tmdbClient.searchMulti("person", 1)).thenReturn(new TmdbPagedResponse<>(1,
                List.of(TestDataFactory.createMultiSearchPerson()), 1, 1));
        mockMvc.perform(get("/api/search/all").param("query", "person"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].mediaType").value("PERSON"))
                .andExpect(jsonPath("$.items[0].posterUrl")
                        .value("https://image.tmdb.org/t/p/w500/person.jpg"));

        long personId = 9303L;
        when(tmdbClient.getPersonDetails(personId)).thenReturn(TestDataFactory.createPersonDetails());
        mockMvc.perform(get("/api/person/{id}", personId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Test Actor"));
    }

    @Test
    void publicTitleReviews_areAnonymousButMineAndCountArePrivate() throws Exception {
        mockMvc.perform(get("/api/reviews")
                        .param("mediaType", "MOVIE")
                        .param("tmdbId", "550"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray());

        mockMvc.perform(get("/api/reviews/mine"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/reviews/count"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/reviews/count").header("Authorization", "Bearer garbage"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void privateGetsAndAllAnonymousWrites_return401() throws Exception {
        mockMvc.perform(get("/api/watchlist")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/favorites")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/ratings")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/profile/summary")).andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/reviews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"MOVIE\",\"tmdbId\":550,\"body\":\"Great\",\"rewatch\":false}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/watchlist")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/movies/550")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/favorites/1")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/watched")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/logs")).andExpect(status().isUnauthorized());
    }

    @Test
    void movieDetails_optionalAuthControlsPersonalState() throws Exception {
        long movieId = 9401L;
        when(tmdbClient.getMovieDetails(movieId)).thenReturn(TestDataFactory.createMovieDetails());

        mockMvc.perform(get("/api/movies/{id}", movieId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal").doesNotExist());
        mockMvc.perform(get("/api/movies/{id}", movieId).header("Authorization", "Bearer garbage"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal").doesNotExist());

        String accessToken = accessTokenFor(registered("movie-details@example.com"));
        mockMvc.perform(get("/api/movies/{id}", movieId).header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.personal.favorite").value(false));
    }

    @Test
    void tvDetails_optionalAuthControlsPersonalState() throws Exception {
        long tvId = 9402L;
        when(tmdbClient.getTvDetails(tvId)).thenReturn(TestDataFactory.createTvDetails());

        mockMvc.perform(get("/api/tv/{id}", tvId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal").doesNotExist());
        mockMvc.perform(get("/api/tv/{id}", tvId).header("Authorization", "Bearer garbage"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal").doesNotExist());

        String accessToken = accessTokenFor(registered("tv-details@example.com"));
        mockMvc.perform(get("/api/tv/{id}", tvId).header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.personal.favorite").value(false));
    }

    @Test
    void refresh_rotates_andOldTokenIsRejectedWithFamilyRevoked() throws Exception {
        String firstRefresh = register("rotate@example.com", "password123");

        String rotated = mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refreshBody(firstRefresh)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        JsonNode rotatedBody = objectMapper.readTree(rotated);
        String secondRefresh = rotatedBody.get("refreshToken").asText();
        assertThat(secondRefresh).isNotEqualTo(firstRefresh);

        // Replaying the first token is treated as theft: 401 and the family is revoked.
        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refreshBody(firstRefresh)))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refreshBody(secondRefresh)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logout_revokesRefreshToken() throws Exception {
        String email = registered("logout@example.com");
        String accessToken = accessTokenFor(email);
        String refresh = login(email).get("refreshToken").asText();

        mockMvc.perform(post("/api/auth/logout")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refreshBody(refresh)))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refreshBody(refresh)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logout_withoutToken_returns401() throws Exception {
        mockMvc.perform(post("/api/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refreshBody("whatever")))
                .andExpect(status().isUnauthorized());
    }

    private String register(String email, String password) throws Exception {
        String body = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of(
                                "email", email,
                                "password", password,
                                "displayName", "Me"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("refreshToken").asText();
    }

    private String accessTokenFor(String email) throws Exception {
        return login(email).get("accessToken").asText();
    }

    private JsonNode login(String email) throws Exception {
        String body = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of(
                                "email", email,
                                "password", "password123"))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    /** Registers a user and returns the normalised email. */
    private String registered(String email) throws Exception {
        register(email, "password123");
        return email.toLowerCase(java.util.Locale.ROOT);
    }

    private String refreshBody(String refreshToken) throws Exception {
        return objectMapper.writeValueAsString(java.util.Map.of("refreshToken", refreshToken));
    }
}
