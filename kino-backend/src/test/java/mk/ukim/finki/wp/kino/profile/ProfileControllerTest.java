package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.ProfileSummaryDto;
import mk.ukim.finki.wp.kino.profile.controller.ProfileController;
import mk.ukim.finki.wp.kino.profile.dto.PinnedFavoriteDto;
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

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(
        excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = {SecurityConfig.class, JwtAuthenticationFilter.class}),
        controllers = ProfileController.class)
class ProfileControllerTest {
    @Autowired private MockMvc mockMvc;
    @MockitoBean private ProfileService profileService;
    @MockitoBean private CacheManager cacheManager;

    @Test
    void summaryReturnsOnlyCanonicalFieldsAndFourSlots() throws Exception {
        when(profileService.summary(7L)).thenReturn(summary(4.5));

        mockMvc.perform(get("/api/profile/summary").with(authentication(principal())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchlistCount").value(12))
                .andExpect(jsonPath("$.likesCount").value(3))
                .andExpect(jsonPath("$.ratingsCount").value(8))
                .andExpect(jsonPath("$.reviewsCount").value(2))
                .andExpect(jsonPath("$.watchedCount").value(5))
                .andExpect(jsonPath("$.watchedThisYearCount").value(4))
                .andExpect(jsonPath("$.averageStars").value(4.5))
                .andExpect(jsonPath("$.ratingDistribution['1']").value(0))
                .andExpect(jsonPath("$.ratingDistribution['9']").value(8))
                .andExpect(jsonPath("$.pinnedFavorites.length()").value(4))
                .andExpect(jsonPath("$.pinnedFavorites[0].slotPosition").value(1))
                .andExpect(jsonPath("$.pinnedFavorites[0].favoriteItemId").hasJsonPath())
                .andExpect(jsonPath("$.pinnedFavorites[0].favoriteItemId").value(nullValue()))
                .andExpect(jsonPath("$.pinnedFavorites[0].title").hasJsonPath())
                .andExpect(jsonPath("$.pinnedFavorites[0].title").value(nullValue()))
                .andExpect(jsonPath("$.favoriteCount").doesNotExist())
                .andExpect(jsonPath("$.ratingCount").doesNotExist())
                .andExpect(jsonPath("$.reviewCount").doesNotExist())
                .andExpect(jsonPath("$.averageScore").doesNotExist());
    }

    @Test
    void summaryWithNoRatingsHasNullAverage() throws Exception {
        when(profileService.summary(7L)).thenReturn(summary(null));

        mockMvc.perform(get("/api/profile/summary").with(authentication(principal())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageStars").hasJsonPath())
                .andExpect(jsonPath("$.averageStars").value(nullValue()))
                .andExpect(jsonPath("$.ratingDistribution.length()").value(10));
    }

    private static ProfileSummaryDto summary(Double averageStars) {
        Map<Integer, Long> distribution = new LinkedHashMap<>();
        for (int score = 1; score <= 10; score++) distribution.put(score, score == 9 ? 8L : 0L);
        List<PinnedFavoriteDto> pins = List.of(
                PinnedFavoriteDto.empty(1), PinnedFavoriteDto.empty(2),
                PinnedFavoriteDto.empty(3), PinnedFavoriteDto.empty(4));
        return new ProfileSummaryDto(12, 3, 8, 2, 5, 4, averageStars, distribution, pins);
    }

    private static TestingAuthenticationToken principal() {
        KinoUserPrincipal user = new KinoUserPrincipal(7L, "a@b.c", "USER");
        return new TestingAuthenticationToken(user, null, "ROLE_USER");
    }
}
