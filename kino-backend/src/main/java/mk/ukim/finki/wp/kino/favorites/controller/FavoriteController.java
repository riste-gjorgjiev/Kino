package mk.ukim.finki.wp.kino.favorites.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.CountDto;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.favorites.FavoriteService;
import mk.ukim.finki.wp.kino.favorites.dto.AddFavoriteItemRequest;
import mk.ukim.finki.wp.kino.favorites.dto.FavoriteEntryDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequestMapping("/api/favorites")
public class FavoriteController {

    private final FavoriteService favoriteService;

    public FavoriteController(FavoriteService favoriteService) {
        this.favoriteService = favoriteService;
    }

    /** Idempotent: 201 when newly favorited, 200 when it already was. */
    @PutMapping
    public ResponseEntity<FavoriteEntryDto> add(@AuthenticationPrincipal KinoUserPrincipal principal,
                                                @RequestBody @Valid AddFavoriteItemRequest request) {
        FavoriteService.SaveResult result = favoriteService.add(principal.getId(), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.dto());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal KinoUserPrincipal principal,
                       @PathVariable @Positive long id) {
        favoriteService.remove(principal.getId(), id);
    }

    @GetMapping
    public PagedResponseDto<FavoriteEntryDto> list(@AuthenticationPrincipal KinoUserPrincipal principal,
                                                   @RequestParam(defaultValue = "1") @Min(value = 1, message = "must be at least 1") int page,
                                                   @RequestParam(required = false) MediaItemType itemType) {
        return favoriteService.list(principal.getId(), page, itemType);
    }

    @GetMapping("/count")
    public CountDto count(@AuthenticationPrincipal KinoUserPrincipal principal) {
        return new CountDto(favoriteService.count(principal.getId()));
    }
}
