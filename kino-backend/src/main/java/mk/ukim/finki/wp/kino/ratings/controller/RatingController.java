package mk.ukim.finki.wp.kino.ratings.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.CountDto;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.ratings.RatingService;
import mk.ukim.finki.wp.kino.ratings.RatingSummaryService;
import mk.ukim.finki.wp.kino.ratings.dto.RateItemRequest;
import mk.ukim.finki.wp.kino.ratings.dto.RatingEntryDto;
import mk.ukim.finki.wp.kino.ratings.dto.RatingSummaryDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequestMapping("/api/ratings")
public class RatingController {

    private final RatingService ratingService;
    private final RatingSummaryService ratingSummaryService;

    public RatingController(RatingService ratingService, RatingSummaryService ratingSummaryService) {
        this.ratingService = ratingService;
        this.ratingSummaryService = ratingSummaryService;
    }

    /** Public exact-target community aggregate; all other ratings routes remain private. */
    @GetMapping("/{mediaType}/{tmdbId}/summary")
    public RatingSummaryDto summary(@PathVariable MediaItemType mediaType,
                                    @PathVariable @Positive long tmdbId) {
        return ratingSummaryService.summary(mediaType, tmdbId);
    }

    /** Upsert: 201 for a first rating, 200 when an existing one was replaced. */
    @PutMapping
    public ResponseEntity<RatingEntryDto> rate(@AuthenticationPrincipal KinoUserPrincipal principal,
                                               @RequestBody @Valid RateItemRequest request) {
        RatingService.SaveResult result = ratingService.rate(principal.getId(), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.dto());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clear(@AuthenticationPrincipal KinoUserPrincipal principal,
                      @PathVariable @Positive long id) {
        ratingService.clear(principal.getId(), id);
    }

    @GetMapping
    public PagedResponseDto<RatingEntryDto> list(@AuthenticationPrincipal KinoUserPrincipal principal,
                                                 @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page,
                                                 @RequestParam(required = false) MediaItemType itemType) {
        return ratingService.list(principal.getId(), page, itemType);
    }

    @GetMapping("/count")
    public CountDto count(@AuthenticationPrincipal KinoUserPrincipal principal) {
        return new CountDto(ratingService.count(principal.getId()));
    }
}
