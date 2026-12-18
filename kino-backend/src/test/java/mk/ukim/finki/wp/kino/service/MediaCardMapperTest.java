package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMultiSearchDto;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import mk.ukim.finki.wp.kino.util.TestDataFactory;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class MediaCardMapperTest {

    private final MediaCardMapper mapper = new MediaCardMapper(
            new ImageUrlBuilder("https://image.tmdb.org/t/p/w500"));

    @Test
    void toCard_personUsesProfileImageAndHasNoTitleMetadata() {
        TmdbMultiSearchDto person = TestDataFactory.createMultiSearchPerson();

        MediaCardDto card = mapper.toCard(person);

        assertEquals(3L, card.getId());
        assertEquals(MediaType.PERSON, card.getMediaType());
        assertEquals("Test Person", card.getTitle());
        assertEquals("https://image.tmdb.org/t/p/w500/person.jpg", card.getPosterUrl());
        assertNull(card.getRating());
        assertNull(card.getDate());
    }

    @Test
    void toCard_unknownTypeDoesNotDefaultToTv() {
        TmdbMultiSearchDto unknown = new TmdbMultiSearchDto();
        unknown.setMediaType("collection");
        unknown.setName("A collection");

        assertThrows(IllegalArgumentException.class, () -> mapper.toCard(unknown));
    }
}
