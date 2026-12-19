package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.exception.ForbiddenException;
import mk.ukim.finki.wp.kino.reviews.controller.ReviewController;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewSummaryDto;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewPageDto;
import mk.ukim.finki.wp.kino.reviews.dto.SaveReviewRequest;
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
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(
        excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = {SecurityConfig.class, JwtAuthenticationFilter.class}),
        controllers = ReviewController.class)
class ReviewControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ReviewService reviewService;

    @MockitoBean
    private CacheManager cacheManager;

    private static ReviewDto dto(boolean mine) {
        ReviewDto dto = new ReviewDto(1L, MediaItemType.MOVIE, MediaType.MOVIE, 550L, 7L, "Riste",
                "Great film", 9, LocalDate.of(2026, 12, 17), false,
                Instant.parse("2026-12-17T20:00:00Z"), Instant.parse("2026-12-17T20:00:00Z"),
                mine, 550L, null, null);
        dto.setTitle("Fight Club");
        dto.setSubtitle("stored subtitle");
        dto.setPosterUrl("/stored.jpg");
        dto.setReleaseDate("1999-10-15");
        return dto;
    }

    @Test
    void create_returns201() throws Exception {
        when(reviewService.create(eq(7L), any(SaveReviewRequest.class))).thenReturn(dto(true));

        mockMvc.perform(post("/api/reviews")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550,"body":"Great film","score":9,
                                 "watchedOn":"2026-12-17","rewatch":false}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.body").value("Great film"))
                .andExpect(jsonPath("$.mine").value(true))
                .andExpect(jsonPath("$.watchedOn").value("2026-12-17"))
                .andExpect(jsonPath("$.title").value("Fight Club"))
                .andExpect(jsonPath("$.subtitle").value("stored subtitle"))
                .andExpect(jsonPath("$.posterUrl").value("/stored.jpg"))
                .andExpect(jsonPath("$.releaseYear").value(1999));
    }

    @Test
    void create_withBlankBody_returns400() throws Exception {
        mockMvc.perform(post("/api/reviews")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550,"body":"   ","rewatch":false}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("body"));
    }

    @Test
    void create_withScoreOutOfRange_returns400() throws Exception {
        mockMvc.perform(post("/api/reviews")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550,"body":"x","score":0,"rewatch":false}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("score"));
    }

    @Test
    void create_withUnreadableBody_returns400() throws Exception {
        mockMvc.perform(post("/api/reviews")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"MOVIE\",\"body\":\"no tmdbId, bad date\",\"watchedOn\":\"nope\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void update_notMine_returns403() throws Exception {
        doThrow(new ForbiddenException("Review 1 belongs to another user"))
                .when(reviewService).update(eq(7L), eq(1L), any(SaveReviewRequest.class));

        mockMvc.perform(put("/api/reviews/1")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550,"body":"Edited","rewatch":false}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Review 1 belongs to another user"));
    }

    @Test
    void list_returnsEntriesAndSummary() throws Exception {
        when(reviewService.listForTitle(7L, MediaItemType.MOVIE, 550L, null, null, 1))
                .thenReturn(new ReviewPageDto(1, 1, 1, List.of(dto(false)), new ReviewSummaryDto(1, 9.0)));

        mockMvc.perform(get("/api/reviews")
                        .with(authentication(principal()))
                        .param("mediaType", "MOVIE")
                        .param("tmdbId", "550"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(1))
                .andExpect(jsonPath("$.items[0].authorDisplayName").value("Riste"))
                .andExpect(jsonPath("$.items[0].score").value(9))
                .andExpect(jsonPath("$.items[0].ratingStars").value(4.5))
                .andExpect(jsonPath("$.summary.averageScore").value(9.0));
    }

    @Test
    void list_asGuest_passesNullViewerId() throws Exception {
        when(reviewService.listForTitle(null, MediaItemType.MOVIE, 550L, null, null, 1))
                .thenReturn(new ReviewPageDto(1, 0, 0, List.of(), new ReviewSummaryDto(0, null)));

        mockMvc.perform(get("/api/reviews")
                        .param("mediaType", "MOVIE")
                        .param("tmdbId", "550"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalResults").value(0));

        org.mockito.Mockito.verify(reviewService)
                .listForTitle(null, MediaItemType.MOVIE, 550L, null, null, 1);
    }

    @Test
    void listWithoutTarget_returns400() throws Exception {
        mockMvc.perform(get("/api/reviews").with(authentication(principal())))
                .andExpect(status().isBadRequest());
    }

    private static TestingAuthenticationToken principal() {
        KinoUserPrincipal user = new KinoUserPrincipal(7L, "a@b.c", "USER");
        return new TestingAuthenticationToken(user, null, "ROLE_USER");
    }
}
