package mk.ukim.finki.wp.kino.ratings;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.ratings.controller.RatingController;
import mk.ukim.finki.wp.kino.ratings.dto.RateItemRequest;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(
        excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = {SecurityConfig.class, JwtAuthenticationFilter.class}),
        controllers = RatingController.class)
class RatingControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private RatingService ratingService;

    @MockitoBean
    private CacheManager cacheManager;

    @Test
    void rate_firstRating_returns201WithScore() throws Exception {
        when(ratingService.rate(eq(7L), any(RateItemRequest.class)))
                .thenReturn(new RatingService.SaveResult(rating(9L, 8), true));

        mockMvc.perform(put("/api/ratings")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550,"score":8}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(9))
                .andExpect(jsonPath("$.score").value(8))
                .andExpect(jsonPath("$.title").value("Fight Club"));
    }

    @Test
    void rate_changedScore_returns200() throws Exception {
        when(ratingService.rate(eq(7L), any(RateItemRequest.class)))
                .thenReturn(new RatingService.SaveResult(rating(9L, 3), false));

        mockMvc.perform(put("/api/ratings")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550,"score":3}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(3));
    }

    @Test
    void rate_outOfRangeScore_returns400() throws Exception {
        mockMvc.perform(put("/api/ratings")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550,"score":11}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("score"));

        mockMvc.perform(put("/api/ratings")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550,"score":0}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void clear_ownRating_returns204() throws Exception {
        mockMvc.perform(delete("/api/ratings/9").with(authentication(principal())))
                .andExpect(status().isNoContent());

        verify(ratingService).clear(7L, 9L);
    }

    @Test
    void count_returnsTotal() throws Exception {
        when(ratingService.count(7L)).thenReturn(12L);

        mockMvc.perform(get("/api/ratings/count").with(authentication(principal())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(12));
    }

    private static Rating rating(long id, int score) {
        Rating rating = new Rating();
        rating.setId(id);
        rating.setItemType(MediaItemType.MOVIE);
        rating.setTmdbId(550L);
        rating.setTitle("Fight Club");
        rating.setScore(score);
        rating.setUpdatedAt(Instant.parse("2026-12-01T10:00:00Z"));
        return rating;
    }

    private static TestingAuthenticationToken principal() {
        KinoUserPrincipal user = new KinoUserPrincipal(7L, "a@b.c", "USER");
        return new TestingAuthenticationToken(user, null, "ROLE_USER");
    }
}
