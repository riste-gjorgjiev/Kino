package mk.ukim.finki.wp.kino.controller;

import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.dto.api.BrowseRequest;
import mk.ukim.finki.wp.kino.dto.api.GenreDto;
import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.InvalidBrowseRequestException;
import mk.ukim.finki.wp.kino.service.BrowseService;
import mk.ukim.finki.wp.kino.service.MediaDetailsService;
import mk.ukim.finki.wp.kino.service.MovieService;
import mk.ukim.finki.wp.kino.service.TvSeasonService;
import mk.ukim.finki.wp.kino.service.TvService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(TestSecurityConfig.class)
@WebMvcTest(excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE,
        classes = {SecurityConfig.class, JwtAuthenticationFilter.class}),
        controllers = {MovieController.class, TvController.class})
class BrowseControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @MockitoBean private MovieService movieService;
    @MockitoBean private TvService tvService;
    @MockitoBean private MediaDetailsService mediaDetailsService;
    @MockitoBean private TvSeasonService tvSeasonService;
    @MockitoBean private BrowseService browseService;
    @MockitoBean private CacheManager cacheManager;

    @Test
    void browseAndGenresExposeCanonicalPublicShapes() throws Exception {
        when(browseService.browseMovies(any(BrowseRequest.class)))
                .thenReturn(new PagedResponseDto<>(1, 500, List.<MediaCardDto>of(), 0));
        when(browseService.getMovieGenres()).thenReturn(List.of(new GenreDto(28L, "Action")));

        mockMvc.perform(get("/api/movies/browse").param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.totalPages").value(500))
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.totalResults").value(0));
        mockMvc.perform(get("/api/movies/genres"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(28))
                .andExpect(jsonPath("$[0].name").value("Action"))
                .andExpect(jsonPath("$[0].genres").doesNotExist());
    }

    @Test
    void classLevelAndPageValidationReturnStructured400() throws Exception {
        mockMvc.perform(get("/api/movies/browse")
                        .param("year", "2020").param("decade", "2020"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Validation failed"));
        mockMvc.perform(get("/api/tv/browse").param("page", "501"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Validation failed"));
        mockMvc.perform(get("/api/movies/browse").param("page", "0"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/movies/browse").param("page", "500"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/movies/browse").param("decade", "2021"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/movies/browse").param("yearFrom", "2022").param("yearTo", "2020"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/movies/browse").param("genreId", "0"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/movies/browse").param("minRating", "10.1"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/movies/browse").param("minRating", "NaN"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void legacyCategoryConflictsReturn400AndValidAliasesPass() throws Exception {
        mockMvc.perform(get("/api/movies/browse")
                        .param("category", "popular").param("popularWindow", "month"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("category"));
        mockMvc.perform(get("/api/movies/browse")
                        .param("category", "upcoming").param("year", "2020"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/movies/browse")
                        .param("category", "top-rated").param("sortBy", "rating"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/movies/browse")
                        .param("sortBy", "rating_desc").param("sortOrder", "asc"))
                .andExpect(status().isBadRequest());

        when(browseService.browseMovies(any(BrowseRequest.class)))
                .thenReturn(new PagedResponseDto<>(1, 1, List.of(), 0));
        mockMvc.perform(get("/api/movies/browse")
                        .param("category", "top-rated").param("sortBy", "vote_average.desc"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/movies/browse")
                        .param("category", "top-rated").param("sortBy", "rating")
                        .param("sortOrder", "desc"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/movies/browse")
                        .param("category", "popular").param("popularWindow", "all_time"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/movies/browse")
                        .param("category", "trending").param("popularWindow", "week"))
                .andExpect(status().isOk());
    }

    @Test
    void mediaSpecificExceptionsAreNotGeneric500s() throws Exception {
        when(browseService.browseMovies(any(BrowseRequest.class)))
                .thenThrow(new InvalidBrowseRequestException("sortBy", "first_air_date sorts are TV-only"));
        mockMvc.perform(get("/api/movies/browse").param("sortBy", "first_air_date.desc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Validation failed"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("sortBy"));

        when(browseService.browseTv(any(BrowseRequest.class)))
                .thenThrow(new InvalidBrowseRequestException("category", "upcoming is a movie category"));
        mockMvc.perform(get("/api/tv/browse").param("category", "upcoming"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("category"));

        when(browseService.browseMovies(any(BrowseRequest.class)))
                .thenThrow(new InvalidBrowseRequestException("category", "on-the-air is a TV category"));
        mockMvc.perform(get("/api/movies/browse").param("category", "on-the-air"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("category"));
    }

    @Test
    void invalidPageAndRequestExceptionsUseDedicatedHandler() throws Exception {
        when(browseService.browseMovies(any(BrowseRequest.class)))
                .thenThrow(new InvalidBrowseRequestException("page", "page must be between 1 and 500"));
        mockMvc.perform(get("/api/movies/browse").param("page", "2"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("page"));

        when(browseService.browseMovies(any(BrowseRequest.class)))
                .thenThrow(new InvalidBrowseRequestException("request", "Browse filters are required"));
        mockMvc.perform(get("/api/movies/browse"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("request"));
    }
}
