package mk.ukim.finki.wp.kino.profile.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import mk.ukim.finki.wp.kino.profile.PinService;
import mk.ukim.finki.wp.kino.profile.dto.PinFavoriteRequest;
import mk.ukim.finki.wp.kino.profile.dto.PinnedFavoriteDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/profile/favorites")
public class ProfilePinController {
    private final PinService pinService;

    public ProfilePinController(PinService pinService) {
        this.pinService = pinService;
    }

    @PutMapping("/{slot}")
    public PinnedFavoriteDto pin(@AuthenticationPrincipal KinoUserPrincipal principal,
                                 @PathVariable @Min(1) @Max(4) int slot,
                                 @RequestBody @Valid PinFavoriteRequest request) {
        return pinService.pin(principal.getId(), slot, request.favoriteItemId());
    }

    @DeleteMapping("/{slot}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unpin(@AuthenticationPrincipal KinoUserPrincipal principal,
                      @PathVariable @Min(1) @Max(4) int slot) {
        pinService.unpin(principal.getId(), slot);
    }
}
