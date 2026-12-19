package mk.ukim.finki.wp.kino.diary;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.diary.controller.DiaryController;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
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

import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE,
        classes = {SecurityConfig.class, JwtAuthenticationFilter.class}), controllers = DiaryController.class)
class DiaryControllerTest {
    @Autowired private MockMvc mvc;
    @MockitoBean private DiaryService diaryService;
    @MockitoBean private CacheManager cacheManager;

    @Test
    void listPassesFiltersAndDisablesCaching() throws Exception {
        when(diaryService.list(7L, 2, 2026, MediaItemType.EPISODE))
                .thenReturn(new PagedResponseDto<>(2, 3, List.of(), 42));

        mvc.perform(get("/api/diary").with(authentication(principal()))
                        .param("page", "2").param("year", "2026").param("mediaType", "EPISODE"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.totalPages").value(3))
                .andExpect(jsonPath("$.totalResults").value(42));
        verify(diaryService).list(7L, 2, 2026, MediaItemType.EPISODE);
    }

    @Test
    void invalidPageYearAndMediaTypeAreRejected() throws Exception {
        mvc.perform(get("/api/diary").with(authentication(principal())).param("page", "0"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/diary").with(authentication(principal())).param("year", "0"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/diary").with(authentication(principal())).param("mediaType", "SEASON"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(diaryService);
    }

    private static TestingAuthenticationToken principal() {
        return new TestingAuthenticationToken(new KinoUserPrincipal(7L, "a@b.c", "USER"), null, "ROLE_USER");
    }
}
