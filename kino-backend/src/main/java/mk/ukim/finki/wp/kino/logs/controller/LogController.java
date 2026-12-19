package mk.ukim.finki.wp.kino.logs.controller;

import jakarta.validation.Valid;
import mk.ukim.finki.wp.kino.logs.LogService;
import mk.ukim.finki.wp.kino.logs.dto.CreateLogRequest;
import mk.ukim.finki.wp.kino.logs.dto.LogResponseDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/logs")
public class LogController {
    private final LogService service;

    public LogController(LogService service) {
        this.service = service;
    }

    @PostMapping
    public LogResponseDto create(@AuthenticationPrincipal KinoUserPrincipal principal,
                                 @RequestBody @Valid CreateLogRequest request) {
        return service.create(principal.getId(), request);
    }
}
