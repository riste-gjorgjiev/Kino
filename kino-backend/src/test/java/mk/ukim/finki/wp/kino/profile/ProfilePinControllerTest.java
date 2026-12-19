package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.profile.controller.ProfilePinController;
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

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE,
        classes = {SecurityConfig.class, JwtAuthenticationFilter.class}), controllers = ProfilePinController.class)
class ProfilePinControllerTest {
    @Autowired private MockMvc mvc;
    @MockitoBean private PinService pinService;
    @MockitoBean private CacheManager cacheManager;

    @Test
    void putReturnsTheStoredPinSlot() throws Exception {
        PinnedFavoriteDto dto = new PinnedFavoriteDto(2, 42L, MediaItemType.MOVIE, MediaType.MOVIE,
                550L, 550L, "Fight Club", null, "/poster.jpg", "1999-10-15");
        when(pinService.pin(7L, 2, 42L)).thenReturn(dto);

        mvc.perform(put("/api/profile/favorites/2").with(authentication(principal()))
                        .contentType("application/json").content("{\"favoriteItemId\":42}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slotPosition").value(2))
                .andExpect(jsonPath("$.favoriteItemId").value(42))
                .andExpect(jsonPath("$.mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.detailId").value(550))
                .andExpect(jsonPath("$.releaseYear").value(1999));
    }

    @Test
    void slotsZeroAndFiveFailValidation() throws Exception {
        for (int slot : new int[]{0, 5}) {
            mvc.perform(put("/api/profile/favorites/" + slot).with(authentication(principal()))
                            .contentType("application/json").content("{\"favoriteItemId\":42}"))
                    .andExpect(status().isBadRequest());
            mvc.perform(delete("/api/profile/favorites/" + slot).with(authentication(principal())))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(pinService);
    }

    @Test
    void duplicateReturns409AndDeleteIsNoContent() throws Exception {
        doThrow(new ConflictException("already pinned")).when(pinService).pin(7L, 1, 42L);
        mvc.perform(put("/api/profile/favorites/1").with(authentication(principal()))
                        .contentType("application/json").content("{\"favoriteItemId\":42}"))
                .andExpect(status().isConflict());

        mvc.perform(delete("/api/profile/favorites/1").with(authentication(principal())))
                .andExpect(status().isNoContent());
        verify(pinService).unpin(7L, 1);
    }

    private static TestingAuthenticationToken principal() {
        return new TestingAuthenticationToken(new KinoUserPrincipal(7L, "a@b.c", "USER"), null, "ROLE_USER");
    }
}
