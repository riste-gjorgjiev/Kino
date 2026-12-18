package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.ProfileSummaryDto;
import mk.ukim.finki.wp.kino.profile.controller.ProfileController;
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

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProfileService profileService;

    @MockitoBean
    private CacheManager cacheManager;

    @Test
    void summary_returnsTheCallersCounts() throws Exception {
        when(profileService.summary(7L)).thenReturn(new ProfileSummaryDto(12, 3, 8, 2, 7.5));

        mockMvc.perform(get("/api/profile/summary").with(authentication(principal())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.watchlistCount").value(12))
                .andExpect(jsonPath("$.favoriteCount").value(3))
                .andExpect(jsonPath("$.ratingCount").value(8))
                .andExpect(jsonPath("$.reviewCount").value(2))
                .andExpect(jsonPath("$.averageScore").value(7.5));
    }

    @Test
    void summary_withNoRatingsHasNoAverage() throws Exception {
        when(profileService.summary(7L)).thenReturn(new ProfileSummaryDto(0, 0, 0, 0, null));

        mockMvc.perform(get("/api/profile/summary").with(authentication(principal())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageScore").doesNotExist());
    }

    private static TestingAuthenticationToken principal() {
        KinoUserPrincipal user = new KinoUserPrincipal(7L, "a@b.c", "USER");
        return new TestingAuthenticationToken(user, null, "ROLE_USER");
    }
}
