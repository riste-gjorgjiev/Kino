package mk.ukim.finki.wp.kino.watched;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import mk.ukim.finki.wp.kino.watched.controller.WatchedController;
import mk.ukim.finki.wp.kino.watched.dto.WatchedCheckRequest;
import mk.ukim.finki.wp.kino.watched.dto.WatchedCheckResponse;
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
import java.util.stream.Collectors;
import java.util.stream.LongStream;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE,
        classes = {SecurityConfig.class, JwtAuthenticationFilter.class}), controllers = WatchedController.class)
class WatchedControllerTest {
    @Autowired private MockMvc mvc;
    @MockitoBean private WatchedService service;
    @MockitoBean private CacheManager cacheManager;

    @Test
    void checkUsesAuthenticatedPrincipalAndReturnsNoStoreResponse() throws Exception {
        WatchedCheckRequest request = new WatchedCheckRequest(MediaItemType.MOVIE, List.of(550L, 551L));
        when(service.check(7L, request)).thenReturn(
                new WatchedCheckResponse(MediaItemType.MOVIE, List.of(550L)));

        mvc.perform(post("/api/watched/check").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"MOVIE\",\"tmdbIds\":[550,551]}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.watchedTmdbIds.length()").value(1))
                .andExpect(jsonPath("$.watchedTmdbIds[0]").value(550));

        verify(service).check(7L, request);
    }

    @Test
    void checkRejectsBeanInvalidJsonBeforeCallingService() throws Exception {
        String tooManyIds = LongStream.rangeClosed(1, 501).boxed()
                .map(String::valueOf).collect(Collectors.joining(","));
        List<String> invalidBodies = List.of(
                "{}",
                "{\"mediaType\":null,\"tmdbIds\":[550]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":null}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[" + tooManyIds + "]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[-550]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[0]}",
                "{\"mediaType\":\"MOVIE\",\"tmdbIds\":[550,null]}",
                "{\"mediaType\":\"PERSON\",\"tmdbIds\":[550]}",
                "{\"mediaType\":\"movie\",\"tmdbIds\":[550]}"
        );

        for (String body : invalidBodies) {
            mvc.perform(post("/api/watched/check").with(authentication(principal()))
                            .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(service);
    }

    @Test
    void checkMapsServiceValidationToBadRequest() throws Exception {
        when(service.check(eq(7L), any())).thenThrow(new BadRequestException("invalid check"));

        mvc.perform(post("/api/watched/check").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"EPISODE\",\"tmdbIds\":[550]}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/watched/check").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"mediaType\":\"MOVIE\",\"tmdbIds\":[550,550]}"))
                .andExpect(status().isBadRequest());

        verify(service, times(2)).check(eq(7L), any());
    }

    private static TestingAuthenticationToken principal() {
        return new TestingAuthenticationToken(new KinoUserPrincipal(7L, "a@b.c", "USER"), null, "ROLE_USER");
    }
}
