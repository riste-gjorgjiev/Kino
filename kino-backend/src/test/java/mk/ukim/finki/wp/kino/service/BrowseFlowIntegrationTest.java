package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreListDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Import(BrowseFlowIntegrationTest.FixedClockConfig.class)
class BrowseFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private CacheManager cacheManager;
    @MockitoBean private TmdbClient tmdbClient;
    private MockMvc mockMvc;

    @TestConfiguration
    static class FixedClockConfig {
        @Bean
        @Primary
        Clock browseTestClock() {
            return Clock.fixed(Instant.parse("2026-12-19T12:00:00Z"), ZoneOffset.UTC);
        }
    }

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        reset(tmdbClient);
        cacheManager.getCacheNames().forEach(name -> {
            Cache cache = cacheManager.getCache(name);
            if (cache != null) cache.clear();
        });
        clear("movieBrowse");
        clear("tvBrowse");
        clear("movieGenres");
        clear("tvGenres");
    }

    private void clear(String name) {
        Cache cache = cacheManager.getCache(name);
        if (cache != null) cache.clear();
    }

    @Test
    void defaultBrowseIsPublicAndNormalizedPageParamsHitTheSameCacheEntry() throws Exception {
        when(tmdbClient.getTrendingMovies("week", 1)).thenReturn(
                new TmdbPagedResponse<>(1, List.<TmdbMovieDto>of(), 800, 0));

        mockMvc.perform(get("/api/movies/browse"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.totalPages").value(500))
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.totalResults").value(0));
        mockMvc.perform(get("/api/movies/browse").param("page", "1"))
                .andExpect(status().isOk());

        verify(tmdbClient, times(1)).getTrendingMovies("week", 1);
    }

    @Test
    void aliasesAndQueryOrderShareNormalizedDiscoverCacheKey() throws Exception {
        when(tmdbClient.discoverMovies(any(BrowseQuery.class))).thenReturn(
                new TmdbPagedResponse<>(1, List.<TmdbMovieDto>of(), 1, 0));

        mockMvc.perform(get("/api/movies/browse")
                        .param("sortBy", "rating_desc")
                        .param("genreId", "28")
                        .param("minRating", "7"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/movies/browse")
                        .param("minRating", "7")
                        .param("sortBy", "vote_average.desc")
                        .param("genreId", "28"))
                .andExpect(status().isOk());

        ArgumentCaptor<BrowseQuery> captor = ArgumentCaptor.forClass(BrowseQuery.class);
        verify(tmdbClient, times(1)).discoverMovies(captor.capture());
        assertEquals("vote_average.desc", captor.getValue().sortBy());
        assertEquals(50, captor.getValue().voteCountGte());
        assertEquals(28L, captor.getValue().genreId());
        assertEquals(7.0, captor.getValue().minRating());
    }

    @Test
    void tvBrowseUsesFirstAirDateAndFixedUtcWindow() throws Exception {
        when(tmdbClient.discoverTvShows(any(BrowseQuery.class))).thenReturn(
                new TmdbPagedResponse<>(1, List.<TmdbTvDto>of(), 1, 0));

        mockMvc.perform(get("/api/tv/browse")
                        .param("popularWindow", "month")
                        .param("genreId", "18")
                        .param("sortBy", "primary_release_date.desc"))
                .andExpect(status().isOk());

        ArgumentCaptor<BrowseQuery> captor = ArgumentCaptor.forClass(BrowseQuery.class);
        verify(tmdbClient).discoverTvShows(captor.capture());
        assertEquals("first_air_date.desc", captor.getValue().sortBy());
        assertEquals(LocalDate.of(2026, 11, 19), captor.getValue().dateFrom());
        assertEquals(LocalDate.of(2026, 12, 19), captor.getValue().dateTo());
    }

    @Test
    void genresArePublicAndCachedAsPublicDtos() throws Exception {
        TmdbGenreDto action = new TmdbGenreDto();
        action.setId(28L);
        action.setName("Action");
        when(tmdbClient.getMovieGenres()).thenReturn(new TmdbGenreListDto(List.of(action)));

        mockMvc.perform(get("/api/movies/genres"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(28))
                .andExpect(jsonPath("$[0].name").value("Action"));
        mockMvc.perform(get("/api/movies/genres"))
                .andExpect(status().isOk());
        verify(tmdbClient, times(1)).getMovieGenres();
    }

    @Test
    void realMediaSpecificValidationReturns400RatherThan500() throws Exception {
        mockMvc.perform(get("/api/movies/browse").param("sortBy", "first_air_date.desc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Validation failed"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("sortBy"));
        mockMvc.perform(get("/api/movies/browse").param("sortBy", "name.asc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("sortBy"));
        mockMvc.perform(get("/api/tv/browse").param("category", "upcoming"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("category"));
        mockMvc.perform(get("/api/movies/browse").param("category", "on-the-air"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("category"));
        mockMvc.perform(get("/api/movies/browse").param("page", "501"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(tmdbClient);
    }
}
