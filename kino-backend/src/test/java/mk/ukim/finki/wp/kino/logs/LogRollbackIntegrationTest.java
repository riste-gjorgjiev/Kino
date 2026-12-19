package mk.ukim.finki.wp.kino.logs;

import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class LogRollbackIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository users;
    @Autowired private RefreshTokenRepository refreshTokens;
    @Autowired private WatchedItemRepository watched;
    @Autowired private RatingRepository ratings;
    @Autowired private FavoriteItemRepository favorites;
    @Autowired private WatchlistItemRepository watchlist;
    @MockitoSpyBean private ReviewRepository reviews;
    @MockitoBean private TmdbClient tmdbClient;

    @Test
    void diaryFailureRollsBackEveryOtherWrite() throws Exception {
        refreshTokens.deleteAll();
        reviews.deleteAll();
        watched.deleteAll();
        ratings.deleteAll();
        favorites.deleteAll();
        watchlist.deleteAll();
        users.deleteAll();
        MockMvc mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        TmdbMovieDetailsDto movie = new TmdbMovieDetailsDto();
        movie.setId(550L);
        movie.setTitle("Fight Club");
        when(tmdbClient.getMovieDetails(550L)).thenReturn(movie);
        String token = register(mvc, "rollback@example.com");
        mvc.perform(put("/api/watchlist").header("Authorization", "Bearer " + token)
                        .contentType("application/json").content("{\"mediaType\":\"MOVIE\",\"tmdbId\":550}"))
                .andExpect(status().isCreated());

        doThrow(new DataIntegrityViolationException("forced diary failure"))
                .when(reviews).saveAndFlush(any(Review.class));
        mvc.perform(post("/api/logs").header("Authorization", "Bearer " + token)
                        .contentType("application/json").content("""
                                {"mediaType":"MOVIE","tmdbId":550,"watchedOn":"2026-12-18",
                                 "rating":9,"favorite":true,"reviewBody":"Rollback me"}
                                """))
                .andExpect(status().isConflict());

        assertEquals(0, watched.count());
        assertEquals(0, ratings.count());
        assertEquals(0, favorites.count());
        assertEquals(0, reviews.count());
        assertEquals(1, watchlist.count(), "The pre-existing watchlist row must also be restored");
    }

    private String register(MockMvc mvc, String email) throws Exception {
        String body = mvc.perform(post("/api/auth/register").contentType("application/json")
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email, "password", "password123", "displayName", "Test"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("accessToken").asText();
    }
}
