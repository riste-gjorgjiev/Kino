package mk.ukim.finki.wp.kino.home.dto;

import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;

import java.util.List;

/** User-agnostic landing content; the complete response is safe to cache. */
public record HomeLandingDto(
        HomeHeroDto hero,
        List<MediaCardDto> popular
) {}
