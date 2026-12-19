package mk.ukim.finki.wp.kino.ratings;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.ratings.controller.RatingController;
import mk.ukim.finki.wp.kino.ratings.dto.RateItemRequest;
import mk.ukim.finki.wp.kino.ratings.dto.RatingSummaryDto;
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
import java.util.LinkedHashMap;
import java.util.Map;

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
    private RatingSummaryService ratingSummaryService;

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

    @Test
    void summary_returnsPublicAggregateWithEveryBucket() throws Exception {
        Map<Integer, Long> distribution = new LinkedHashMap<>();
        for (int score = 1; score <= 10; score++) distribution.put(score, 0L);
        distribution.put(8, 2L);
        distribution.put(10, 1L);
        when(ratingSummaryService.summary(MediaItemType.MOVIE, 550L))
                .thenReturn(new RatingSummaryDto(4.3, 3, 4, 2, distribution));

        mockMvc.perform(get("/api/ratings/MOVIE/550/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageStars").value(4.3))
                .andExpect(jsonPath("$.totalRatings").value(3))
                .andExpect(jsonPath("$.totalWatches").value(4))
                .andExpect(jsonPath("$.totalLikes").value(2))
                .andExpect(jsonPath("$.distribution['1']").value(0))
                .andExpect(jsonPath("$.distribution['8']").value(2))
                .andExpect(jsonPath("$.distribution['10']").value(1));

        verify(ratingSummaryService).summary(MediaItemType.MOVIE, 550L);
    }

    @Test
    void summary_rejectsNonPositiveIdsAndInvalidMediaTypes() throws Exception {
        mockMvc.perform(get("/api/ratings/MOVIE/0/summary"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/ratings/PERSON/550/summary"))
                .andExpect(status().isBadRequest());

        when(ratingSummaryService.summary(MediaItemType.EPISODE, 1396L))
                .thenThrow(new BadRequestException("mediaType must be MOVIE or TV"));
        mockMvc.perform(get("/api/ratings/EPISODE/1396/summary"))
                .andExpect(status().isBadRequest());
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
