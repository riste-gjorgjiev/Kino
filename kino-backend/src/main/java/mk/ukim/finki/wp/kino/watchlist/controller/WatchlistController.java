package mk.ukim.finki.wp.kino.watchlist.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import mk.ukim.finki.wp.kino.watchlist.WatchlistService;
import mk.ukim.finki.wp.kino.watchlist.dto.AddWatchlistItemRequest;
import mk.ukim.finki.wp.kino.watchlist.dto.WatchlistCountDto;
import mk.ukim.finki.wp.kino.watchlist.dto.WatchlistEntryDto;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequestMapping("/api/watchlist")
public class WatchlistController {

    private final WatchlistService watchlistService;

    public WatchlistController(WatchlistService watchlistService) {
        this.watchlistService = watchlistService;
    }

    /**
     * Idempotent save: 201 when the title was newly added, 200 when it was already
     * there (its snapshot is refreshed either way).
     */
    @PutMapping
    public ResponseEntity<WatchlistEntryDto> add(@AuthenticationPrincipal KinoUserPrincipal principal,
                                                 @RequestBody @Valid AddWatchlistItemRequest request) {
        WatchlistService.SaveResult result = watchlistService.add(principal.getId(), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.dto());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal KinoUserPrincipal principal,
                       @PathVariable @Positive long id) {
        watchlistService.remove(principal.getId(), id);
    }

    @GetMapping
    public PagedResponseDto<WatchlistEntryDto> list(@AuthenticationPrincipal KinoUserPrincipal principal,
                                                    @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page,
                                                    @RequestParam(required = false) String sortBy,
                                                    @RequestParam(defaultValue = "desc") String sortOrder,
                                                    @RequestParam(required = false) MediaItemType itemType) {
        return watchlistService.list(principal.getId(), page, sortBy, sortOrder, itemType);
    }

    /** Total saved titles, independent of paging and type filters. */
    @GetMapping("/count")
    public WatchlistCountDto count(@AuthenticationPrincipal KinoUserPrincipal principal) {
        return new WatchlistCountDto(watchlistService.count(principal.getId()));
    }
}
