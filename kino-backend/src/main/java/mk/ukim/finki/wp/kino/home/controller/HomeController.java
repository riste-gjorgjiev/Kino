package mk.ukim.finki.wp.kino.home.controller;

import mk.ukim.finki.wp.kino.home.HomeActivityService;
import mk.ukim.finki.wp.kino.home.HomeLandingService;
import mk.ukim.finki.wp.kino.home.dto.HomeActivityDto;
import mk.ukim.finki.wp.kino.home.dto.HomeLandingDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/home")
public class HomeController {

    private final HomeLandingService landingService;
    private final HomeActivityService activityService;

    public HomeController(HomeLandingService landingService, HomeActivityService activityService) {
        this.landingService = landingService;
        this.activityService = activityService;
    }

    @GetMapping("/landing")
    public HomeLandingDto landing() {
        return landingService.getLanding();
    }

    @GetMapping("/activity")
    public List<HomeActivityDto> activity(@AuthenticationPrincipal KinoUserPrincipal principal) {
        return activityService.list(principal.getId());
    }
}
