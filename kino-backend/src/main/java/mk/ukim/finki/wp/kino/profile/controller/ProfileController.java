package mk.ukim.finki.wp.kino.profile.controller;

import mk.ukim.finki.wp.kino.dto.api.ProfileSummaryDto;
import mk.ukim.finki.wp.kino.profile.ProfileService;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {

    private final ProfileService profileService;

    public ProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    /** Counts for the caller only; profiles are private in Phase 3. */
    @GetMapping("/summary")
    public ProfileSummaryDto summary(@AuthenticationPrincipal KinoUserPrincipal principal) {
        return profileService.summary(principal.getId());
    }
}
