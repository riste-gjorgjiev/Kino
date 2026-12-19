package mk.ukim.finki.wp.kino.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.BrowseRequest;
import mk.ukim.finki.wp.kino.dto.api.GenreDto;
import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.MediaFilterDto;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.dto.api.MediaDetailsDto;
import mk.ukim.finki.wp.kino.service.BrowseService;
import mk.ukim.finki.wp.kino.service.MediaDetailsService;
import mk.ukim.finki.wp.kino.service.MovieService;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Validated
@RestController
@RequestMapping("/api/movies")
public class MovieController {
    private final MovieService movieService;
    private final MediaDetailsService mediaDetailsService;

    /* Optional only to keep the original two-argument controller usable in isolation. */
    @Autowired(required = false)
    private BrowseService browseService;

    public MovieController(MovieService movieService, MediaDetailsService mediaDetailsService) {
        this.movieService = movieService;
        this.mediaDetailsService = mediaDetailsService;
    }

    @GetMapping("/browse")
    public PagedResponseDto<MediaCardDto> browse(@Valid @ModelAttribute BrowseRequest request) {
        return browseService.browseMovies(request);
    }

    @GetMapping("/genres")
    public List<GenreDto> genres() {
        return browseService.getMovieGenres();
    }

    @GetMapping("/{id}")
    public MediaDetailsDto details(@PathVariable @Positive long id,
                                   @AuthenticationPrincipal KinoUserPrincipal principal){
        return mediaDetailsService.getMovieDetails(id, principal == null ? null : principal.getId());
    }

    @GetMapping("/trending")
    public PagedResponseDto<MediaCardDto> trending(
            @RequestParam(defaultValue = "day") @Pattern(regexp = "day|week", message = "must be 'day' or 'week'") String window,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page,
            @RequestParam(required = false) Integer yearFrom,
            @RequestParam(required = false) Integer yearTo,
            @RequestParam(required = false) String sortBy,
            @RequestParam(defaultValue = "asc") String sortOrder
    ){
        MediaFilterDto filter = new MediaFilterDto(yearFrom, yearTo, sortBy, sortOrder);
        return movieService.getTrendingMovies(window, page, filter);
    }

    @GetMapping("/popular")
    public PagedResponseDto<MediaCardDto> popular(
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page,
            @RequestParam(required = false) Integer yearFrom,
            @RequestParam(required = false) Integer yearTo,
            @RequestParam(required = false) String sortBy,
            @RequestParam(defaultValue = "asc") String sortOrder
    ){
        MediaFilterDto filter = new MediaFilterDto(yearFrom, yearTo, sortBy, sortOrder);
        return movieService.getPopularMovies(page, filter);
    }

    @GetMapping("/top-rated")
    public PagedResponseDto<MediaCardDto> topRated(
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page,
            @RequestParam(required = false) Integer yearFrom,
            @RequestParam(required = false) Integer yearTo,
            @RequestParam(required = false) String sortBy,
            @RequestParam(defaultValue = "asc") String sortOrder
    ){
        MediaFilterDto filter = new MediaFilterDto(yearFrom, yearTo, sortBy, sortOrder);
        return movieService.getTopRatedMovies(page, filter);
    }

    @GetMapping("/upcoming")
    public PagedResponseDto<MediaCardDto> upcoming(
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page,
            @RequestParam(required = false) Integer yearFrom,
            @RequestParam(required = false) Integer yearTo,
            @RequestParam(required = false) String sortBy,
            @RequestParam(defaultValue = "asc") String sortOrder

    ){
        MediaFilterDto filter = new MediaFilterDto(yearFrom, yearTo, sortBy, sortOrder);
        return movieService.getUpcomingMovies(page, filter);
    }
}
