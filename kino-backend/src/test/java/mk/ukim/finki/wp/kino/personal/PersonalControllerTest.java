package mk.ukim.finki.wp.kino.personal;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchEntryDto;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchResponseDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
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

import java.util.Collections;
import java.util.List;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(
        excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE,
                classes = {SecurityConfig.class, JwtAuthenticationFilter.class}),
        controllers = PersonalController.class)
class PersonalControllerTest {
    @Autowired private MockMvc mockMvc;

    @MockitoBean private PersonalStateService personalStateService;
    @MockitoBean private MediaSnapshotService snapshotService;
    @MockitoBean private CacheManager cacheManager;

    @Test
    void batchUsesJwtViewerAndReturnsTargetPersonalAndNullableRowIds() throws Exception {
        MediaTargetDto target = new MediaTargetDto(MediaItemType.MOVIE, 550L, null, null);
        PersonalBatchEntryDto entry = new PersonalBatchEntryDto(target,
                new PersonalStateDto(false, false, null, false, 0), null, null, null);
        when(personalStateService.batch(7L, List.of(target)))
                .thenReturn(new PersonalBatchResponseDto(List.of(entry)));

        mockMvc.perform(post("/api/personal/batch")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"targets":[{"mediaType":"MOVIE","tmdbId":550,
                                "seasonNumber":null,"episodeNumber":null}]}
                                """))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.items[0].target.mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.items[0].target.tmdbId").value(550))
                .andExpect(jsonPath("$.items[0].target.seasonNumber").hasJsonPath())
                .andExpect(jsonPath("$.items[0].personal.inWatchlist").value(false))
                .andExpect(jsonPath("$.items[0].personal.favorite").value(false))
                .andExpect(jsonPath("$.items[0].personal.rating").hasJsonPath())
                .andExpect(jsonPath("$.items[0].personal.watched").value(false))
                .andExpect(jsonPath("$.items[0].personal.logCount").value(0))
                .andExpect(jsonPath("$.items[0].watchlistItemId").hasJsonPath())
                .andExpect(jsonPath("$.items[0].watchlistItemId").value(nullValue()))
                .andExpect(jsonPath("$.items[0].favoriteItemId").hasJsonPath())
                .andExpect(jsonPath("$.items[0].favoriteItemId").value(nullValue()))
                .andExpect(jsonPath("$.items[0].ratingId").hasJsonPath())
                .andExpect(jsonPath("$.items[0].ratingId").value(nullValue()));

        verify(personalStateService).batch(7L, List.of(target));
        verifyNoInteractions(snapshotService);
    }

    @Test
    void batchRejectsEmptyOversizedAndBeanInvalidTargets() throws Exception {
        String fiftyOneTargets = String.join(",", Collections.nCopies(51,
                "{\"mediaType\":\"MOVIE\",\"tmdbId\":550}"));

        mockMvc.perform(post("/api/personal/batch").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"targets\":[]}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/personal/batch").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"targets\":[" + fiftyOneTargets + "]}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/personal/batch").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"targets\":[{\"mediaType\":\"MOVIE\",\"tmdbId\":0}]}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/personal/batch").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"targets\":[{\"mediaType\":\"EPISODE\",\"tmdbId\":1396," +
                                "\"seasonNumber\":-1,\"episodeNumber\":1}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.path").value("/api/personal/batch"))
                .andExpect(jsonPath("$.fieldErrors[0].field")
                        .value(org.hamcrest.Matchers.containsString("seasonNumber")));
        mockMvc.perform(post("/api/personal/batch").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"targets\":[{\"mediaType\":\"EPISODE\",\"tmdbId\":1396," +
                                "\"seasonNumber\":0,\"episodeNumber\":0}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.path").value("/api/personal/batch"))
                .andExpect(jsonPath("$.fieldErrors[0].field")
                        .value(org.hamcrest.Matchers.containsString("episodeNumber")));
        mockMvc.perform(post("/api/personal/batch").with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"targets\":[null]}"))
                .andExpect(status().isBadRequest());

        verify(personalStateService, never()).batch(any(), any());
        verifyNoInteractions(snapshotService);
    }

    private static TestingAuthenticationToken principal() {
        KinoUserPrincipal user = new KinoUserPrincipal(7L, "a@b.c", "USER");
        return new TestingAuthenticationToken(user, null, "ROLE_USER");
    }
}
