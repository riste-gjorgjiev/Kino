package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.reviews.controller.ReviewController;
import mk.ukim.finki.wp.kino.reviews.dto.RecentReviewDto;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE,
        classes = {SecurityConfig.class, JwtAuthenticationFilter.class}), controllers = ReviewController.class)
class RecentReviewControllerTest {
    @Autowired private MockMvc mockMvc;
    @MockitoBean private ReviewService reviewService;
    @MockitoBean private RecentReviewService recentReviewService;
    @MockitoBean private CacheManager cacheManager;

    @Test
    void recentReturnsOnlyThePublicCardFields() throws Exception {
        when(recentReviewService.recent()).thenReturn(List.of(new RecentReviewDto(
                4L, MediaItemType.EPISODE, MediaType.TV, 1396L, 1396L,
                "Show — Pilot", "S1E1", "/poster.jpg", "2024-01-01", "Alice", null,
                Instant.parse("2026-12-19T00:00:00Z"), 1, 1)));

        mockMvc.perform(get("/api/reviews/recent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$[0].id").value(4))
                .andExpect(jsonPath("$[0].itemType").value("EPISODE"))
                .andExpect(jsonPath("$[0].mediaType").value("TV"))
                .andExpect(jsonPath("$[0].tmdbId").value(1396))
                .andExpect(jsonPath("$[0].detailId").value(1396))
                .andExpect(jsonPath("$[0].title").value("Show — Pilot"))
                .andExpect(jsonPath("$[0].subtitle").value("S1E1"))
                .andExpect(jsonPath("$[0].posterUrl").value("/poster.jpg"))
                .andExpect(jsonPath("$[0].releaseDate").value("2024-01-01"))
                .andExpect(jsonPath("$[0].authorDisplayName").value("Alice"))
                .andExpect(jsonPath("$[0].score").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$[0].createdAt").value("2026-12-19T00:00:00Z"))
                .andExpect(jsonPath("$[0].seasonNumber").value(1))
                .andExpect(jsonPath("$[0].episodeNumber").value(1))
                .andExpect(jsonPath("$[0].authorId").doesNotExist())
                .andExpect(jsonPath("$[0].email").doesNotExist())
                .andExpect(jsonPath("$[0].userId").doesNotExist())
                .andExpect(jsonPath("$[0].mine").doesNotExist())
                .andExpect(jsonPath("$[0].body").doesNotExist())
                .andExpect(jsonPath("$[0].watchedOn").doesNotExist())
                .andExpect(jsonPath("$[0].rewatch").doesNotExist())
                .andExpect(jsonPath("$[0].updatedAt").doesNotExist());
    }
}
