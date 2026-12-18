package mk.ukim.finki.wp.kino.home.dto;

import mk.ukim.finki.wp.kino.dto.api.MediaType;

import java.util.List;

/** The single trending movie promoted above the landing-page card rows. */
public record HomeHeroDto(
        Long id,
        MediaType mediaType,
        String title,
        Integer releaseYear,
        String backdropUrl,
        String tagline,
        List<String> directors
) {}
