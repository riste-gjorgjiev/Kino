package mk.ukim.finki.wp.kino.reviews.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.CountDto;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.reviews.RecentReviewService;
import mk.ukim.finki.wp.kino.reviews.ReviewService;
import mk.ukim.finki.wp.kino.reviews.dto.RecentReviewDto;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewPageDto;
import mk.ukim.finki.wp.kino.reviews.dto.SaveReviewRequest;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Validated
@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

    private final ReviewService reviewService;

    /* Optional only to keep the original controller constructor usable in isolation. */
    @Autowired(required = false)
    private RecentReviewService recentReviewService;

    public ReviewController(ReviewService reviewService) {
        this.reviewService = reviewService;
    }

    /** Adds one entry to the caller's log. Always a new entry: reviewing twice is a rewatch. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ReviewDto create(@AuthenticationPrincipal KinoUserPrincipal principal,
                            @RequestBody @Valid SaveReviewRequest request) {
        return reviewService.create(principal.getId(), request);
    }

    @PutMapping("/{id}")
    public ReviewDto update(@AuthenticationPrincipal KinoUserPrincipal principal,
                            @PathVariable @Positive long id,
                            @RequestBody @Valid SaveReviewRequest request) {
        return reviewService.update(principal.getId(), id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal KinoUserPrincipal principal,
                       @PathVariable @Positive long id) {
        reviewService.delete(principal.getId(), id);
    }

    /** Reviews for one title: guests and signed-in users may read them. */
    @GetMapping
    public ReviewPageDto listForTitle(@AuthenticationPrincipal KinoUserPrincipal principal,
                                      @RequestParam MediaItemType mediaType,
                                      @RequestParam @Positive long tmdbId,
                                      @RequestParam(required = false) @Min(value = 0, message = "must be at least 0") Integer seasonNumber,
                                      @RequestParam(required = false) @Min(value = 1, message = "must be at least 1") Integer episodeNumber,
                                      @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page) {
        Long viewerId = principal == null ? null : principal.getId();
        return reviewService.listForTitle(viewerId, mediaType, tmdbId, seasonNumber, episodeNumber, page);
    }

    /** Public cross-user feed; unlike /mine and /count this exact route is permitAll. */
    @GetMapping("/recent")
    public List<RecentReviewDto> recent() {
        return recentReviewService.recent();
    }

    /** The caller's whole log, newest first. */
    @GetMapping("/mine")
    public PagedResponseDto<ReviewDto> mine(@AuthenticationPrincipal KinoUserPrincipal principal,
                                            @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page) {
        return reviewService.listMine(principal.getId(), page);
    }

    @GetMapping("/count")
    public CountDto count(@AuthenticationPrincipal KinoUserPrincipal principal) {
        return new CountDto(reviewService.count(principal.getId()));
    }
}
