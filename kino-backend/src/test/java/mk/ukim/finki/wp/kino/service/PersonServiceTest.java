package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PersonCreditDto;
import mk.ukim.finki.wp.kino.dto.api.PersonCreditRoleDto;
import mk.ukim.finki.wp.kino.dto.api.PersonDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonMovieCastDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonMovieCrewDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonTvCastDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonTvCrewDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import mk.ukim.finki.wp.kino.util.TestDataFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PersonServiceTest {

    @Mock
    private TmdbClient tmdbClient;

    private PersonService personService;

    @BeforeEach
    void setUp() {
        personService = new PersonService(
                tmdbClient,
                new ImageUrlBuilder("https://image.tmdb.org/t/p/w500")
        );
    }

    @Test
    void getPersonDetails_mapsBasicFields() {
        stubPerson();
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(null);
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(null);

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(1000L, result.getId());
        assertEquals("Test Actor", result.getName());
        assertEquals("A test actor biography", result.getBiography());
        assertEquals("https://image.tmdb.org/t/p/w500/actor.jpg", result.getProfileUrl());
        assertEquals("1980-05-15", result.getBirthday());
        assertEquals("Los Angeles, California, USA", result.getPlaceOfBirth());
        assertEquals("Acting", result.getKnownForDepartment());
        assertEquals(2, result.getAlsoKnownAs().size());
    }

    @Test
    void getPersonDetails_normalizesBlankStrings() {
        var person = TestDataFactory.createPersonDetails();
        person.setBiography("   ");
        person.setDeathday("");
        person.setPlaceOfBirth(null);
        when(tmdbClient.getPersonDetails(anyLong())).thenReturn(person);
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(null);
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(null);

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertNull(result.getBiography());
        assertNull(result.getDeathday());
        assertNull(result.getPlaceOfBirth());
    }

    @Test
    void getPersonDetails_mergesMovieAndTvCredits() {
        stubPerson();
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(
                TestDataFactory.createPersonMovieCredits(List.of(
                        TestDataFactory.createPersonMovieCast(100L, "Movie One", "2024-01-15", 7.5, "Character A"),
                        TestDataFactory.createPersonMovieCast(101L, "Movie Two", "2023-06-20", 8.0, "Character B")
                ))
        );
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(
                TestDataFactory.createPersonTvCredits(List.of(
                        TestDataFactory.createPersonTvCast(200L, "TV Show One", "2024-04-10", 8.5, "Character C")
                ))
        );

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(3, result.getCredits().size());
        assertEquals("TV Show One", result.getCredits().get(0).getTitle());
        assertEquals(MediaType.TV, result.getCredits().get(0).getMediaType());
        assertEquals("Movie One", result.getCredits().get(1).getTitle());
        assertEquals(MediaType.MOVIE, result.getCredits().get(1).getMediaType());
        assertEquals("Movie Two", result.getCredits().get(2).getTitle());
        assertTrue(result.getCredits().stream().allMatch(credit -> credit.getRoles() != null));
    }

    @Test
    void getPersonDetails_aggregatesCastAndCrewByMediaTypeAndId() {
        stubPerson();
        TmdbPersonMovieCastDto movieCast = TestDataFactory.createPersonMovieCast(
                100L, "Shared Numeric Id", "2024-01-15", 7.5, "Character A", 10.0, "movie-cast");
        TmdbPersonMovieCrewDto movieDirector = TestDataFactory.createPersonMovieCrew(
                100L, "Shared Numeric Id", "2024-01-15", 7.5,
                "Directing", "Director", 20.0, "movie-crew");
        TmdbPersonTvCastDto tvCast = TestDataFactory.createPersonTvCast(
                100L, "Shared Numeric Id", "2024-01-15", 8.0, "TV Character", 15.0, "tv-cast");
        TmdbPersonTvCrewDto tvProducer = TestDataFactory.createPersonTvCrew(
                100L, "Shared Numeric Id", "2024-01-15", 8.0,
                "Production", "Producer", 12.0, "tv-crew");
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(
                TestDataFactory.createPersonMovieCredits(List.of(movieCast), List.of(movieDirector)));
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(
                TestDataFactory.createPersonTvCredits(List.of(tvCast), List.of(tvProducer)));

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(2, result.getCredits().size(), "the same numeric movie and TV id must remain distinct");
        PersonCreditDto movie = credit(result, MediaType.MOVIE, 100L);
        assertEquals(2, movie.getRoles().size());
        assertEquals("Character A", movie.getCharacter());
        assertEquals(20.0, movie.getPopularity());
        PersonCreditRoleDto director = role(movie, PersonCreditRoleDto.CREW, "movie-crew");
        assertEquals("Directing", director.getDepartment());
        assertEquals("Director", director.getJob());
        assertNull(director.getCharacter());
        assertEquals("Character A", role(movie, PersonCreditRoleDto.CAST, "movie-cast").getCharacter());

        PersonCreditDto tv = credit(result, MediaType.TV, 100L);
        assertEquals(2, tv.getRoles().size());
        assertEquals("TV Character", tv.getCharacter());
        assertEquals(15.0, tv.getPopularity());
        assertEquals("Producer", role(tv, PersonCreditRoleDto.CREW, "tv-crew").getJob());
    }

    @Test
    void getPersonDetails_deduplicatesRolesByCreditIdThenFallbackFields() {
        stubPerson();
        TmdbPersonMovieCastDto first = TestDataFactory.createPersonMovieCast(
                100L, "Movie", "2024-01-15", 7.0, "First Character", 1.0, "shared-credit");
        TmdbPersonMovieCastDto sameCredit = TestDataFactory.createPersonMovieCast(
                100L, "Movie", "2024-01-15", 7.0, "Must Not Replace First", 99.0, "shared-credit");
        TmdbPersonMovieCastDto blankCredit = TestDataFactory.createPersonMovieCast(
                100L, "Movie", "2024-01-15", 7.0, "Fallback Character", null, " ");
        TmdbPersonMovieCastDto nullCreditDuplicate = TestDataFactory.createPersonMovieCast(
                100L, "Movie", "2024-01-15", 7.0, "Fallback Character", null, null);
        TmdbPersonMovieCastDto differentFallback = TestDataFactory.createPersonMovieCast(
                100L, "Movie", "2024-01-15", 7.0, "Different Character", null, "");
        TmdbPersonMovieCastDto secondCredit = TestDataFactory.createPersonMovieCast(
                100L, "Movie", "2024-01-15", 7.0, "Second Character", null, "second-credit");
        TmdbPersonMovieCrewDto director = TestDataFactory.createPersonMovieCrew(
                100L, "Movie", "2024-01-15", 7.0, "Directing", "Director", 50.0, " ");
        TmdbPersonMovieCrewDto directorDuplicate = TestDataFactory.createPersonMovieCrew(
                100L, "Movie", "2024-01-15", 7.0, "Directing", "Director", null, null);
        TmdbPersonMovieCrewDto producer = TestDataFactory.createPersonMovieCrew(
                100L, "Movie", "2024-01-15", 7.0, "Production", "Producer", null, "");
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(TestDataFactory.createPersonMovieCredits(
                List.of(first, sameCredit, blankCredit, nullCreditDuplicate, differentFallback, secondCredit),
                List.of(director, directorDuplicate, producer)));
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(null);

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(1, result.getCredits().size());
        PersonCreditDto credit = result.getCredits().getFirst();
        assertEquals(6, credit.getRoles().size());
        assertEquals("First Character", credit.getCharacter());
        assertEquals(99.0, credit.getPopularity(), "popularity uses the maximum non-null value");
        assertEquals(1, credit.getRoles().stream().filter(r -> "shared-credit".equals(r.getCreditId())).count());
        assertEquals("First Character", role(credit, PersonCreditRoleDto.CAST, "shared-credit").getCharacter());
        assertEquals(1, credit.getRoles().stream()
                .filter(r -> "Fallback Character".equals(r.getCharacter())).count());
        assertEquals(1, credit.getRoles().stream()
                .filter(r -> "Director".equals(r.getJob())).count());
        assertEquals(1, credit.getRoles().stream()
                .filter(r -> "Producer".equals(r.getJob())).count());
    }

    @Test
    void getPersonDetails_returnsAllCreditsBeyondFormerFiftyCap() {
        stubPerson();
        List<TmdbPersonMovieCastDto> manyMovies = new ArrayList<>();
        for (int i = 0; i < 60; i++) {
            manyMovies.add(TestDataFactory.createPersonMovieCast(
                    (long) (100 + i), "Movie " + i, "2024-01-" + String.format("%02d", (i % 28) + 1),
                    7.0, "Character " + i));
        }
        List<TmdbPersonMovieCrewDto> crew = List.of(
                TestDataFactory.createPersonMovieCrew(1000L, "Crew One", "2020-01-01", 6.0, "Directing", "Director"),
                TestDataFactory.createPersonMovieCrew(1001L, "Crew Two", "2020-01-02", 6.0, "Production", "Producer"),
                TestDataFactory.createPersonMovieCrew(1002L, "Crew Three", "2020-01-03", 6.0, "Writing", "Writer")
        );
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(
                TestDataFactory.createPersonMovieCredits(manyMovies, crew));
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(null);

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(63, result.getCredits().size());
        assertEquals(63L, result.getCredits().stream()
                .map(credit -> credit.getMediaType() + ":" + credit.getId()).distinct().count());
    }

    @Test
    void getPersonDetails_mergesNonNullMetadataAndNormalizesNullableRoleFields() {
        stubPerson();
        TmdbPersonMovieCastDto emptyCast = TestDataFactory.createPersonMovieCast(
                100L, " ", null, null, " ", null, " ");
        emptyCast.setPosterPath(null);
        TmdbPersonMovieCastDto laterCast = TestDataFactory.createPersonMovieCast(
                100L, null, null, null, "Later Character", 5.0, "later-cast");
        laterCast.setPosterPath(" ");
        TmdbPersonMovieCastDto nullId = TestDataFactory.createPersonMovieCast(
                null, "Ignored", "2025-01-01", 10.0, "Ignored");
        TmdbPersonMovieCrewDto crew = TestDataFactory.createPersonMovieCrew(
                100L, " Recovered Title ", " 2022-01-01 ", 8.8,
                " Directing ", " Director ", 9.0, "");
        crew.setPosterPath("/crew-poster.jpg");
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(TestDataFactory.createPersonMovieCredits(
                Arrays.asList(emptyCast, null, laterCast, nullId), Arrays.asList(null, crew)));
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(null);

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(1, result.getCredits().size());
        PersonCreditDto credit = result.getCredits().getFirst();
        assertEquals("Recovered Title", credit.getTitle());
        assertEquals("https://image.tmdb.org/t/p/w500/crew-poster.jpg", credit.getPosterUrl());
        assertEquals("2022-01-01", credit.getDate());
        assertEquals(8.8, credit.getRating());
        assertEquals(9.0, credit.getPopularity());
        assertEquals("Later Character", credit.getCharacter());
        assertEquals(3, credit.getRoles().size());
        PersonCreditRoleDto emptyRole = credit.getRoles().getFirst();
        assertNull(emptyRole.getCreditId());
        assertNull(emptyRole.getCharacter());
        assertNull(emptyRole.getDepartment());
        assertNull(emptyRole.getJob());
        PersonCreditRoleDto crewRole = role(credit, PersonCreditRoleDto.CREW, null);
        assertEquals("Directing", crewRole.getDepartment());
        assertEquals("Director", crewRole.getJob());
    }

    @Test
    void getPersonDetails_handlesNullCreditsGracefully() {
        stubPerson();
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(null);
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(null);

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertNotNull(result.getCredits());
        assertTrue(result.getCredits().isEmpty());
    }

    @Test
    void getPersonDetails_handlesCreditFetchFailureGracefully() {
        stubPerson();
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenThrow(new RuntimeException("TMDB down"));
        when(tmdbClient.getPersonTvCredits(anyLong())).thenThrow(new RuntimeException("TMDB down"));

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertNotNull(result);
        assertEquals("Test Actor", result.getName());
        assertTrue(result.getCredits().isEmpty());
    }

    @Test
    void getPersonDetails_oneCreditFailureDoesNotHideOtherMediaType() {
        stubPerson();
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenThrow(new RuntimeException("Movie TMDB down"));
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(TestDataFactory.createPersonTvCredits(
                List.of(), List.of(TestDataFactory.createPersonTvCrew(
                        200L, "Surviving TV", "2024-01-01", 8.0, "Directing", "Director"))));

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(1, result.getCredits().size());
        assertEquals("Surviving TV", result.getCredits().getFirst().getTitle());
        assertEquals("Director", result.getCredits().getFirst().getRoles().getFirst().getJob());
    }

    @Test
    void getPersonDetails_sortsByPopularityWhenDatesAreEqual() {
        stubPerson();
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(
                TestDataFactory.createPersonMovieCredits(List.of(
                        TestDataFactory.createPersonMovieCast(100L, "Popular Low Rating", "2024-01-15",
                                2.0, "Character A", 50.0, "a"),
                        TestDataFactory.createPersonMovieCast(101L, "Unpopular High Rating", "2024-01-15",
                                9.0, "Character B", 5.0, "b")
                ))
        );
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(null);

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(2, result.getCredits().size());
        assertEquals("Popular Low Rating", result.getCredits().get(0).getTitle());
        assertEquals("Unpopular High Rating", result.getCredits().get(1).getTitle());
    }

    @Test
    void getPersonDetails_sortsByTitleMediaTypeAndIdForExactTies() {
        stubPerson();
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(TestDataFactory.createPersonMovieCredits(List.of(
                TestDataFactory.createPersonMovieCast(2L, "Same", "2024-01-15", 7.0, "A", 5.0, "m2"),
                TestDataFactory.createPersonMovieCast(1L, "Same", "2024-01-15", 7.0, "A", 5.0, "m1"),
                TestDataFactory.createPersonMovieCast(3L, "Alpha", "2024-01-15", 7.0, "A", 5.0, "m3")
        )));
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(TestDataFactory.createPersonTvCredits(List.of(
                TestDataFactory.createPersonTvCast(1L, "Same", "2024-01-15", 7.0, "A", 5.0, "t1")
        )));

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(List.of("MOVIE:3:Alpha", "MOVIE:1:Same", "MOVIE:2:Same", "TV:1:Same"),
                result.getCredits().stream()
                        .map(credit -> credit.getMediaType() + ":" + credit.getId() + ":" + credit.getTitle())
                        .toList());
    }

    @Test
    void getPersonDetails_nullDatesAndPopularitySortLast() {
        stubPerson();
        when(tmdbClient.getPersonMovieCredits(anyLong())).thenReturn(TestDataFactory.createPersonMovieCredits(List.of(
                TestDataFactory.createPersonMovieCast(100L, "No Date Low", null, 7.0, "A", null, "a"),
                TestDataFactory.createPersonMovieCast(101L, "No Date High", null, 7.0, "A", 100.0, "b"),
                TestDataFactory.createPersonMovieCast(102L, "With Date", "2024-01-15", 7.0, "A", null, "c")
        )));
        when(tmdbClient.getPersonTvCredits(anyLong())).thenReturn(null);

        PersonDetailsDto result = personService.getPersonDetails(1000L);

        assertEquals(List.of("With Date", "No Date High", "No Date Low"),
                result.getCredits().stream().map(PersonCreditDto::getTitle).toList());
        assertNull(result.getCredits().get(0).getPopularity());
        assertNull(result.getCredits().get(1).getDate());
        assertNull(result.getCredits().get(2).getDate());
    }

    private void stubPerson() {
        when(tmdbClient.getPersonDetails(anyLong())).thenReturn(TestDataFactory.createPersonDetails());
    }

    private static PersonCreditDto credit(PersonDetailsDto details, MediaType type, long id) {
        return details.getCredits().stream()
                .filter(credit -> credit.getMediaType() == type && credit.getId() == id)
                .findFirst()
                .orElseThrow();
    }

    private static PersonCreditRoleDto role(PersonCreditDto credit, String type, String creditId) {
        return credit.getRoles().stream()
                .filter(role -> type.equals(role.getType()))
                .filter(role -> creditId == null ? role.getCreditId() == null : creditId.equals(role.getCreditId()))
                .findFirst()
                .orElseThrow();
    }
}
