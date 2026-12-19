package mk.ukim.finki.wp.kino.controller;

import mk.ukim.finki.wp.kino.dto.api.CrewDto;
import mk.ukim.finki.wp.kino.dto.api.CrewGroupDto;
import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.MediaFilterDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.dto.api.MediaDetailsDto;
import mk.ukim.finki.wp.kino.service.MediaDetailsService;
import mk.ukim.finki.wp.kino.service.MovieService;
import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import mk.ukim.finki.wp.kino.config.SecurityConfig;
import mk.ukim.finki.wp.kino.config.TestSecurityConfig;
import mk.ukim.finki.wp.kino.util.TestDataFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.cache.CacheManager;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@Import(TestSecurityConfig.class)
@WebMvcTest(excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = {SecurityConfig.class, JwtAuthenticationFilter.class}), controllers = MovieController.class)
class MovieControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private MovieService movieService;

    @MockitoBean
    private CacheManager cacheManager;

    @MockitoBean
    private MediaDetailsService mediaDetailsService;

    @Test
    void trending_withDefaultParams_callsServiceWithDayAndPage1() throws Exception {
        MediaCardDto card = new MediaCardDto(1L, MediaType.MOVIE, "Test Movie", "/poster.jpg", 7.5, "2024-01-15");
        PagedResponseDto<MediaCardDto> response = new PagedResponseDto<>(1, 5, List.of(card), 100);

        when(movieService.getTrendingMovies(eq("day"), eq(1), any(MediaFilterDto.class))).thenReturn(response);

        mockMvc.perform(get("/api/movies/trending"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(1))
            .andExpect(jsonPath("$.totalPages").value(5))
            .andExpect(jsonPath("$.items[0].title").value("Test Movie"))
            .andExpect(jsonPath("$.items[0].mediaType").value("MOVIE"));

        verify(movieService).getTrendingMovies(eq("day"), eq(1), any(MediaFilterDto.class));
    }

    @Test
    void trending_withCustomParams_passesToService() throws Exception {
        PagedResponseDto<MediaCardDto> response = new PagedResponseDto<>(2, 10, List.of(), 200);

        when(movieService.getTrendingMovies(eq("week"), eq(2), any(MediaFilterDto.class))).thenReturn(response);

        mockMvc.perform(get("/api/movies/trending")
                .param("window", "week")
                .param("page", "2"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(2));

        verify(movieService).getTrendingMovies(eq("week"), eq(2), any(MediaFilterDto.class));
    }

    @Test
    void popular_withDefaultPage_callsServiceWithPage1() throws Exception {
        PagedResponseDto<MediaCardDto> response = new PagedResponseDto<>(1, 5, List.of(), 100);

        when(movieService.getPopularMovies(eq(1), any(MediaFilterDto.class))).thenReturn(response);

        mockMvc.perform(get("/api/movies/popular"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(1));

        verify(movieService).getPopularMovies(eq(1), any(MediaFilterDto.class));
    }

    @Test
    void popular_withCustomPage_passesToService() throws Exception {
        PagedResponseDto<MediaCardDto> response = new PagedResponseDto<>(3, 10, List.of(), 300);

        when(movieService.getPopularMovies(eq(3), any(MediaFilterDto.class))).thenReturn(response);

        mockMvc.perform(get("/api/movies/popular").param("page", "3"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(3));

        verify(movieService).getPopularMovies(eq(3), any(MediaFilterDto.class));
    }

    @Test
    void topRated_withDefaultPage_callsServiceWithPage1() throws Exception {
        PagedResponseDto<MediaCardDto> response = new PagedResponseDto<>(1, 5, List.of(), 100);

        when(movieService.getTopRatedMovies(eq(1), any(MediaFilterDto.class))).thenReturn(response);

        mockMvc.perform(get("/api/movies/top-rated"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(1));

        verify(movieService).getTopRatedMovies(eq(1), any(MediaFilterDto.class));
    }

    @Test
    void topRated_withCustomPage_passesToService() throws Exception {
        PagedResponseDto<MediaCardDto> response = new PagedResponseDto<>(2, 8, List.of(), 200);

        when(movieService.getTopRatedMovies(eq(2), any(MediaFilterDto.class))).thenReturn(response);

        mockMvc.perform(get("/api/movies/top-rated").param("page", "2"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(2));

        verify(movieService).getTopRatedMovies(eq(2), any(MediaFilterDto.class));
    }

    @Test
    void upcoming_withDefaultPage_callsServiceWithPage1() throws Exception {
        PagedResponseDto<MediaCardDto> response = new PagedResponseDto<>(1, 5, List.of(), 100);

        when(movieService.getUpcomingMovies(eq(1), any(MediaFilterDto.class))).thenReturn(response);

        mockMvc.perform(get("/api/movies/upcoming"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(1));

        verify(movieService).getUpcomingMovies(eq(1), any(MediaFilterDto.class));
    }

    @Test
    void upcoming_withCustomPage_passesToService() throws Exception {
        PagedResponseDto<MediaCardDto> response = new PagedResponseDto<>(4, 12, List.of(), 400);

        when(movieService.getUpcomingMovies(eq(4), any(MediaFilterDto.class))).thenReturn(response);

        mockMvc.perform(get("/api/movies/upcoming").param("page", "4"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(4));

        verify(movieService).getUpcomingMovies(eq(4), any(MediaFilterDto.class));
    }

    @Test
    void details_callsMediaDetailsServiceWithId() throws Exception {
        MediaDetailsDto details = TestDataFactory.createMovieDetailsDto();
        details.setDirectors(List.of("Director One"));
        details.setCrew(List.of(
                new CrewGroupDto("Director", List.of(new CrewDto(200L, "Director One", "Director",
                        "Directing", "/director.jpg"))),
                new CrewGroupDto("Writer", List.of()),
                new CrewGroupDto("Creator", List.of()),
                new CrewGroupDto("Cinematography", List.of()),
                new CrewGroupDto("Composer", List.of())));
        details.setSpokenLanguages(List.of("English"));
        details.setProductionCountries(List.of("United States"));
        details.setImdbId("tt0137523");

        when(mediaDetailsService.getMovieDetails(eq(550L), isNull())).thenReturn(details);

        mockMvc.perform(get("/api/movies/550"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(1))
            .andExpect(jsonPath("$.title").value("Test Movie"))
            .andExpect(jsonPath("$.mediaType").value("MOVIE"))
            .andExpect(jsonPath("$.runtimeMinutes").value(120))
            .andExpect(jsonPath("$.directors[0]").value("Director One"))
            .andExpect(jsonPath("$.crew").isArray())
            .andExpect(jsonPath("$.crew.length()").value(5))
            .andExpect(jsonPath("$.crew[0].role").value("Director"))
            .andExpect(jsonPath("$.crew[0].members[0].id").value(200))
            .andExpect(jsonPath("$.crew[0].members[0].name").value("Director One"))
            .andExpect(jsonPath("$.crew[0].members[0].job").value("Director"))
            .andExpect(jsonPath("$.crew[0].members[0].department").value("Directing"))
            .andExpect(jsonPath("$.crew[0].members[0].profileUrl").value("/director.jpg"))
            .andExpect(jsonPath("$.crew[1].role").value("Writer"))
            .andExpect(jsonPath("$.crew[2].role").value("Creator"))
            .andExpect(jsonPath("$.crew[3].role").value("Cinematography"))
            .andExpect(jsonPath("$.crew[4].role").value("Composer"))
            .andExpect(jsonPath("$.spokenLanguages[0]").value("English"))
            .andExpect(jsonPath("$.productionCountries[0]").value("United States"))
            .andExpect(jsonPath("$.imdbId").value("tt0137523"))
            .andExpect(jsonPath("$.runtime").doesNotExist())
            .andExpect(jsonPath("$.episodeRuntime").doesNotExist())
            .andExpect(jsonPath("$.directorCredits").doesNotExist())
            .andExpect(jsonPath("$.creatorCredits").doesNotExist());

        verify(mediaDetailsService).getMovieDetails(eq(550L), isNull());
    }
}
