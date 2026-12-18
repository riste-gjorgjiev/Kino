package mk.ukim.finki.wp.kino.watchlist;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import mk.ukim.finki.wp.kino.watchlist.controller.WatchlistController;
import mk.ukim.finki.wp.kino.watchlist.dto.AddWatchlistItemRequest;
import mk.ukim.finki.wp.kino.watchlist.dto.WatchlistEntryDto;
import org.springframework.cache.CacheManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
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
        controllers = WatchlistController.class)
class WatchlistControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private WatchlistService watchlistService;

    @MockitoBean
    private CacheManager cacheManager;

    @Test
    void add_newItem_returns201WithEntry() throws Exception {
        WatchlistItem item = new WatchlistItem();
        item.setId(42L);
        item.setItemType(MediaItemType.MOVIE);
        item.setTmdbId(550L);
        item.setTitle("Fight Club");
        item.setCreatedAt(Instant.parse("2026-12-01T10:00:00Z"));
        when(watchlistService.add(eq(7L), any(AddWatchlistItemRequest.class)))
                .thenReturn(new WatchlistService.SaveResult(item, true));

        mockMvc.perform(put("/api/watchlist")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.title").value("Fight Club"))
                .andExpect(jsonPath("$.mediaType").value("MOVIE"))
                .andExpect(jsonPath("$.itemType").value("MOVIE"));
    }

    @Test
    void add_existingItem_returns200() throws Exception {
        WatchlistItem item = new WatchlistItem();
        item.setId(42L);
        item.setItemType(MediaItemType.TV);
        item.setTmdbId(1396L);
        item.setTitle("Breaking Bad");
        when(watchlistService.add(eq(7L), any(AddWatchlistItemRequest.class)))
                .thenReturn(new WatchlistService.SaveResult(item, false));

        mockMvc.perform(put("/api/watchlist")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"TV","tmdbId":1396}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mediaType").value("TV"));
    }

    @Test
    void add_episode_acceptsSeasonAndEpisode() throws Exception {
        WatchlistItem item = new WatchlistItem();
        item.setId(5L);
        item.setItemType(MediaItemType.EPISODE);
        item.setTmdbId(1396L);
        item.setParentTmdbId(1396L);
        item.setSeasonNumber(1);
        item.setEpisodeNumber(2);
        item.setTitle("Breaking Bad — Cat's in the Bag...");
        when(watchlistService.add(eq(7L), any(AddWatchlistItemRequest.class)))
                .thenReturn(new WatchlistService.SaveResult(item, true));

        mockMvc.perform(put("/api/watchlist")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"EPISODE","tmdbId":1396,"seasonNumber":1,"episodeNumber":2}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.itemType").value("EPISODE"))
                .andExpect(jsonPath("$.seasonNumber").value(1))
                .andExpect(jsonPath("$.episodeNumber").value(2));
    }

    @Test
    void add_missingTmdbId_returnsFieldErrors() throws Exception {
        mockMvc.perform(put("/api/watchlist")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("tmdbId"));
    }

    @Test
    void add_illegalEpisodeShape_returns409() throws Exception {
        when(watchlistService.add(eq(7L), any(AddWatchlistItemRequest.class)))
                .thenThrow(new ConflictException("episodeNumber is required for EPISODE items"));

        mockMvc.perform(put("/api/watchlist")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"EPISODE","tmdbId":1396,"seasonNumber":1}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("episodeNumber is required for EPISODE items"));
    }

    @Test
    void remove_ownItem_returns204() throws Exception {
        mockMvc.perform(delete("/api/watchlist/5").with(authentication(principal())))
                .andExpect(status().isNoContent());

        verify(watchlistService).remove(7L, 5L);
    }

    @Test
    void remove_unknownOrForeignItem_returns404() throws Exception {
        org.mockito.Mockito.doThrow(new NotFoundException("Watchlist item 5 was not found"))
                .when(watchlistService).remove(7L, 5L);

        mockMvc.perform(delete("/api/watchlist/5").with(authentication(principal())))
                .andExpect(status().isNotFound());
    }

    @Test
    void remove_withNonPositiveId_returns400() throws Exception {
        mockMvc.perform(delete("/api/watchlist/0").with(authentication(principal())))
                .andExpect(status().isBadRequest());
    }

    @Test
    void list_passesPagingSortAndType() throws Exception {
        WatchlistEntryDto entry = new WatchlistEntryDto(
                1L, MediaItemType.MOVIE, mk.ukim.finki.wp.kino.dto.api.MediaType.MOVIE, 550L, "Fight Club", null, null,
                "1999-10-15", 8.4, Instant.parse("2026-12-01T10:00:00Z"), 550L, null, null);
        when(watchlistService.list(7L, 2, "title", "asc", MediaItemType.MOVIE))
                .thenReturn(new PagedResponseDto<>(2, 3, List.of(entry), 41));

        mockMvc.perform(get("/api/watchlist")
                        .with(authentication(principal()))
                        .param("page", "2")
                        .param("sortBy", "title")
                        .param("sortOrder", "asc")
                        .param("itemType", "MOVIE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.totalPages").value(3))
                .andExpect(jsonPath("$.totalResults").value(41))
                .andExpect(jsonPath("$.items[0].title").value("Fight Club"));
    }

    @Test
    void count_returnsSavedTotal() throws Exception {
        when(watchlistService.count(7L)).thenReturn(23L);

        mockMvc.perform(get("/api/watchlist/count").with(authentication(principal())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(23));
    }

    @Test
    void list_withUnknownItemType_returns400() throws Exception {
        mockMvc.perform(get("/api/watchlist")
                        .with(authentication(principal()))
                        .param("itemType", "PERSON"))
                .andExpect(status().isBadRequest());
    }

    private TestingAuthenticationToken principal() {
        KinoUserPrincipal user = new KinoUserPrincipal(7L, "a@b.c", "USER");
        return new TestingAuthenticationToken(user, null, "ROLE_USER");
    }
}
