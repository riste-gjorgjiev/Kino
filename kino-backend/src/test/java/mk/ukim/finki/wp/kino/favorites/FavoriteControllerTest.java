package mk.ukim.finki.wp.kino.favorites;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.favorites.controller.FavoriteController;
import mk.ukim.finki.wp.kino.favorites.dto.AddFavoriteItemRequest;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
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

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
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
        controllers = FavoriteController.class)
class FavoriteControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private FavoriteService favoriteService;

    @MockitoBean
    private CacheManager cacheManager;

    @Test
    void add_newFavorite_returns201() throws Exception {
        when(favoriteService.add(eq(7L), any(AddFavoriteItemRequest.class)))
                .thenReturn(new FavoriteService.SaveResult(item(42L), true));

        mockMvc.perform(put("/api/favorites")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.title").value("Fight Club"))
                .andExpect(jsonPath("$.detailId").value(550));
    }

    @Test
    void add_existingFavorite_returns200() throws Exception {
        when(favoriteService.add(eq(7L), any(AddFavoriteItemRequest.class)))
                .thenReturn(new FavoriteService.SaveResult(item(42L), false));

        mockMvc.perform(put("/api/favorites")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE","tmdbId":550}
                                """))
                .andExpect(status().isOk());
    }

    @Test
    void add_missingTmdbId_returns400() throws Exception {
        mockMvc.perform(put("/api/favorites")
                        .with(authentication(principal()))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"mediaType":"MOVIE"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("tmdbId"));
    }

    @Test
    void remove_ownItem_returns204() throws Exception {
        mockMvc.perform(delete("/api/favorites/5").with(authentication(principal())))
                .andExpect(status().isNoContent());

        verify(favoriteService).remove(7L, 5L);
    }

    @Test
    void remove_foreignItem_returns404() throws Exception {
        doThrow(new NotFoundException("Favorite 5 was not found")).when(favoriteService).remove(7L, 5L);

        mockMvc.perform(delete("/api/favorites/5").with(authentication(principal())))
                .andExpect(status().isNotFound());
    }

    @Test
    void count_returnsTotal() throws Exception {
        when(favoriteService.count(7L)).thenReturn(4L);

        mockMvc.perform(get("/api/favorites/count").with(authentication(principal())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(4));
    }

    private static FavoriteItem item(long id) {
        FavoriteItem item = new FavoriteItem();
        item.setId(id);
        item.setItemType(MediaItemType.MOVIE);
        item.setTmdbId(550L);
        item.setTitle("Fight Club");
        item.setCreatedAt(Instant.parse("2026-12-01T10:00:00Z"));
        return item;
    }

    private static TestingAuthenticationToken principal() {
        KinoUserPrincipal user = new KinoUserPrincipal(7L, "a@b.c", "USER");
        return new TestingAuthenticationToken(user, null, "ROLE_USER");
    }
}
