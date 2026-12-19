package mk.ukim.finki.wp.kino.watched.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalContextDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import mk.ukim.finki.wp.kino.watched.WatchedService;
import mk.ukim.finki.wp.kino.watched.dto.MarkWatchedRequest;
import mk.ukim.finki.wp.kino.watched.dto.WatchedCheckRequest;
import mk.ukim.finki.wp.kino.watched.dto.WatchedCheckResponse;
import mk.ukim.finki.wp.kino.watched.dto.WatchedEntryDto;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequestMapping("/api/watched")
public class WatchedController {
    private final WatchedService service;

    public WatchedController(WatchedService service) {
        this.service = service;
    }

    @PostMapping("/check")
    public ResponseEntity<WatchedCheckResponse> check(@AuthenticationPrincipal KinoUserPrincipal principal,
                                                       @RequestBody @Valid WatchedCheckRequest request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.check(principal.getId(), request));
    }

    @PutMapping
    public ResponseEntity<PersonalContextDto> mark(@AuthenticationPrincipal KinoUserPrincipal principal,
                                                    @RequestBody @Valid MarkWatchedRequest request) {
        WatchedService.MarkResult result = service.mark(principal.getId(), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(result.context());
    }

    @DeleteMapping("/{mediaType}/{tmdbId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unmark(@AuthenticationPrincipal KinoUserPrincipal principal,
                       @PathVariable MediaItemType mediaType,
                       @PathVariable @Positive long tmdbId,
                       @RequestParam(required = false) @Min(0) Integer seasonNumber,
                       @RequestParam(required = false) @Min(1) Integer episodeNumber) {
        service.unmark(principal.getId(), mediaType, tmdbId, seasonNumber, episodeNumber);
    }

    @GetMapping
    public PagedResponseDto<WatchedEntryDto> list(@AuthenticationPrincipal KinoUserPrincipal principal,
                                                   @RequestParam(defaultValue = "1") @Min(1) int page,
                                                   @RequestParam(required = false) MediaItemType mediaType,
                                                   @RequestParam(required = false) @Min(1) @Max(10) Integer minRating,
                                                   @RequestParam(required = false) @Min(1000) @Max(2990) Integer decade,
                                                   @RequestParam(defaultValue = "recent")
                                                   @Pattern(regexp = "recent|title|releaseDate|rating") String sortBy,
                                                   @RequestParam(defaultValue = "desc")
                                                   @Pattern(regexp = "asc|desc") String sortOrder) {
        return service.list(principal.getId(), page, mediaType, minRating, decade, sortBy, sortOrder);
    }
}
