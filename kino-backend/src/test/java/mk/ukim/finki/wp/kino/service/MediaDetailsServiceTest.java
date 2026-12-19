package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.api.CrewDto;
import mk.ukim.finki.wp.kino.dto.api.CrewGroupDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.api.MediaDetailsDto;
import mk.ukim.finki.wp.kino.dto.api.VideoDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCastDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCastRoleDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreditsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreatorDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCrewDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCrewJobDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbExternalIdsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbProductionCountryDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbSpokenLanguageDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbVideoDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbVideoResponseDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import mk.ukim.finki.wp.kino.util.TestDataFactory;
import mk.ukim.finki.wp.kino.watchlist.WatchlistService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MediaDetailsServiceTest {

    @Mock
    private TmdbClient tmdbClient;

    @Mock
    private WatchlistService watchlistService;

    @Mock
    private mk.ukim.finki.wp.kino.favorites.FavoriteService favoriteService;

    @Mock
    private mk.ukim.finki.wp.kino.ratings.RatingService ratingService;

    private MediaDetailsService mediaDetailsService;

    @BeforeEach
    void setUp() {
        mediaDetailsService = new MediaDetailsService(
                tmdbClient, new ImageUrlBuilder("https://image.tmdb.org/t/p/w500"),
                watchlistService, favoriteService, ratingService);
    }

    @Test
    void getMovieDetails_onlyYouTubeVideosOfAllowedTypesReturned() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(null);

        List<TmdbVideoDto> videos = List.of(
            TestDataFactory.createVideo("v1", "k1", "YT Trailer", "YouTube", "Trailer", true, "2024-01-15"),
            TestDataFactory.createVideo("v2", "k2", "Vimeo Trailer", "Vimeo", "Trailer", true, "2024-01-15"),
            TestDataFactory.createVideo("v3", "k3", "YT Interview", "YouTube", "Interview", true, "2024-01-15"),
            TestDataFactory.createVideo("v4", "k4", "YT Teaser", "YouTube", "Teaser", true, "2024-01-15"),
            TestDataFactory.createVideo("v5", "k5", "YT Clip", "YouTube", "Clip", false, "2024-01-15"),
            TestDataFactory.createVideo("v6", "k6", "YT Featurette", "YouTube", "Featurette", false, "2024-01-15")
        );
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(TestDataFactory.createTmdbVideoResponse(videos));

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertEquals(4, result.getVideos().size());
        assertTrue(result.getVideos().stream().allMatch(v -> v.getSite().equalsIgnoreCase("YouTube")));
        assertTrue(result.getVideos().stream().allMatch(v ->
            v.getType().equalsIgnoreCase("Trailer") ||
            v.getType().equalsIgnoreCase("Teaser") ||
            v.getType().equalsIgnoreCase("Clip") ||
            v.getType().equalsIgnoreCase("Featurette")
        ));
    }

    @Test
    void getMovieDetails_sortingPriorityOfficialTrailerFirst() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(null);

        List<TmdbVideoDto> videos = List.of(
            TestDataFactory.createVideo("v1", "k1", "Clip", "YouTube", "Clip", false, "2024-03-15"),
            TestDataFactory.createVideo("v2", "k2", "Unofficial Trailer", "YouTube", "Trailer", false, "2024-02-15"),
            TestDataFactory.createVideo("v3", "k3", "Official Trailer", "YouTube", "Trailer", true, "2024-01-15"),
            TestDataFactory.createVideo("v4", "k4", "Teaser", "YouTube", "Teaser", true, "2024-04-15")
        );
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(TestDataFactory.createTmdbVideoResponse(videos));

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        List<VideoDto> sorted = result.getVideos();
        assertEquals(4, sorted.size());
        assertEquals("v3", sorted.get(0).getId());
        assertEquals("v4", sorted.get(1).getId());
        assertEquals("v2", sorted.get(2).getId());
        assertEquals("v1", sorted.get(3).getId());
    }

    @Test
    void getMovieDetails_videosCappedAt12() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(null);

        List<TmdbVideoDto> videos = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            videos.add(TestDataFactory.createVideo("v" + i, "k" + i, "Video " + i, "YouTube", "Trailer", false, "2024-01-15"));
        }
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(TestDataFactory.createTmdbVideoResponse(videos));

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertEquals(12, result.getVideos().size());
    }

    @Test
    void getMovieDetails_nullResponseReturnsEmptyList() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(null);

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertNotNull(result.getVideos());
        assertTrue(result.getVideos().isEmpty());
    }

    @Test
    void getMovieDetails_nullResultsReturnsEmptyList() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(null);

        TmdbVideoResponseDto response = new TmdbVideoResponseDto();
        response.setId(1L);
        response.setResults(null);
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(response);

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertNotNull(result.getVideos());
        assertTrue(result.getVideos().isEmpty());
    }

    @Test
    void getTvDetails_onlyYouTubeVideosOfAllowedTypesReturned() {
        when(tmdbClient.getTvDetails(anyLong())).thenReturn(TestDataFactory.createTvDetails());
        when(tmdbClient.getTvCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getTvKeywords(anyLong())).thenReturn(null);
        when(tmdbClient.getTvRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getTvSimilar(anyLong(), anyInt())).thenReturn(null);

        List<TmdbVideoDto> videos = List.of(
            TestDataFactory.createVideo("v1", "k1", "YT Trailer", "YouTube", "Trailer", true, "2024-01-15"),
            TestDataFactory.createVideo("v2", "k2", "Vimeo Trailer", "Vimeo", "Trailer", true, "2024-01-15"),
            TestDataFactory.createVideo("v3", "k3", "YT Behind Scenes", "YouTube", "Behind the Scenes", true, "2024-01-15")
        );
        when(tmdbClient.getTvVideos(anyLong())).thenReturn(TestDataFactory.createTmdbVideoResponse(videos));

        MediaDetailsDto result = mediaDetailsService.getTvDetails(1L);

        assertEquals(1, result.getVideos().size());
        assertEquals("v1", result.getVideos().get(0).getId());
    }

    @Test
    void getMovieDetails_newestPublishedFirst() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(null);

        List<TmdbVideoDto> videos = List.of(
            TestDataFactory.createVideo("v1", "k1", "Old Trailer", "YouTube", "Trailer", true, "2023-01-15"),
            TestDataFactory.createVideo("v2", "k2", "New Trailer", "YouTube", "Trailer", true, "2024-06-15"),
            TestDataFactory.createVideo("v3", "k3", "Mid Trailer", "YouTube", "Trailer", true, "2024-01-15")
        );
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(TestDataFactory.createTmdbVideoResponse(videos));

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        List<VideoDto> sorted = result.getVideos();
        assertEquals("v2", sorted.get(0).getId());
        assertEquals("v3", sorted.get(1).getId());
        assertEquals("v1", sorted.get(2).getId());
    }

    @Test
    void getMovieDetails_populatesKeywords() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(
                TestDataFactory.createTmdbMovieKeywords(List.of(
                        TestDataFactory.createKeyword(1L, "superhero"),
                        TestDataFactory.createKeyword(2L, "  blank-name  ")
                ))
        );

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertEquals(2, result.getKeywords().size());
        assertEquals("superhero", result.getKeywords().get(0).getName());
        assertEquals("blank-name", result.getKeywords().get(1).getName());
    }

    @Test
    void getTvDetails_populatesKeywordsUsingResultsField() {
        when(tmdbClient.getTvDetails(anyLong())).thenReturn(TestDataFactory.createTvDetails());
        when(tmdbClient.getTvCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getTvVideos(anyLong())).thenReturn(null);
        when(tmdbClient.getTvRecommendations(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getTvSimilar(anyLong(), anyInt())).thenReturn(null);
        when(tmdbClient.getTvKeywords(anyLong())).thenReturn(
                TestDataFactory.createTmdbTvKeywords(List.of(TestDataFactory.createKeyword(3L, "drama")))
        );

        MediaDetailsDto result = mediaDetailsService.getTvDetails(1L);

        assertEquals(1, result.getKeywords().size());
        assertEquals("drama", result.getKeywords().get(0).getName());
    }

    @Test
    void getMovieDetails_combinesRecommendationsAndSimilarAndCapsAt12() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(null);

        List<TmdbMovieDto> recs = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            recs.add(TestDataFactory.createMovie(100L + i, "Rec " + i, "/p" + i + ".jpg"));
        }
        List<TmdbMovieDto> sims = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            sims.add(TestDataFactory.createMovie(200L + i, "Sim " + i, "/s" + i + ".jpg"));
        }

        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(
                TestDataFactory.createPagedResponse(recs)
        );
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(
                TestDataFactory.createPagedResponse(sims)
        );

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertEquals(12, result.getRecommendations().size());
        assertTrue(result.getRecommendations().stream()
                .allMatch(r -> r.getMediaType() == MediaType.MOVIE));
    }

    @Test
    void getMovieDetails_deduplicatesRecommendationsAndSimilar() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieKeywords(anyLong())).thenReturn(null);

        TmdbMovieDto shared = TestDataFactory.createMovie(999L, "Shared", "/shared.jpg");
        List<TmdbMovieDto> recs = List.of(shared);
        List<TmdbMovieDto> sims = List.of(shared);

        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(
                TestDataFactory.createPagedResponse(recs)
        );
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(
                TestDataFactory.createPagedResponse(sims)
        );

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertEquals(1, result.getRecommendations().size());
        assertEquals(999L, result.getRecommendations().get(0).getId());
    }

    @Test
    void getMovieDetails_nonCriticalFailuresReturnEmptyLists() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(null);
        when(tmdbClient.getMovieKeywords(anyLong())).thenThrow(new RuntimeException("TMDB down"));
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenThrow(new RuntimeException("TMDB down"));
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenThrow(new RuntimeException("TMDB down"));

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertNotNull(result);
        assertTrue(result.getKeywords().isEmpty());
        assertTrue(result.getRecommendations().isEmpty());
    }

    @Test
    void getMovieDetails_anonymousViewerHasNoPersonalState() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(TestDataFactory.createTmdbVideoResponse(new ArrayList<>()));
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(new TmdbPagedResponse<>(1, new ArrayList<TmdbMovieDto>(), 1, 0));
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(new TmdbPagedResponse<>(1, new ArrayList<TmdbMovieDto>(), 1, 0));

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertNull(result.getPersonal());
    }

    @Test
    void getMovieDetails_signedInViewerGetsWatchlistState() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(TestDataFactory.createTmdbVideoResponse(new ArrayList<>()));
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(new TmdbPagedResponse<>(1, new ArrayList<TmdbMovieDto>(), 1, 0));
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(new TmdbPagedResponse<>(1, new ArrayList<TmdbMovieDto>(), 1, 0));
        when(watchlistService.isSaved(7L, mk.ukim.finki.wp.kino.dto.api.MediaItemType.MOVIE, 1L)).thenReturn(true);

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L, 7L);

        assertNotNull(result.getPersonal());
        assertTrue(result.getPersonal().isInWatchlist());
    }

    @Test
    void getMovieDetails_signedInViewerGetsFavoriteAndRatingState() {
        when(tmdbClient.getMovieDetails(anyLong())).thenReturn(TestDataFactory.createMovieDetails());
        when(tmdbClient.getMovieCredits(anyLong())).thenReturn(TestDataFactory.createCredits());
        when(tmdbClient.getMovieVideos(anyLong())).thenReturn(TestDataFactory.createTmdbVideoResponse(new ArrayList<>()));
        when(tmdbClient.getMovieRecommendations(anyLong(), anyInt())).thenReturn(new TmdbPagedResponse<>(1, new ArrayList<TmdbMovieDto>(), 1, 0));
        when(tmdbClient.getMovieSimilar(anyLong(), anyInt())).thenReturn(new TmdbPagedResponse<>(1, new ArrayList<TmdbMovieDto>(), 1, 0));
        when(favoriteService.isFavorite(7L, mk.ukim.finki.wp.kino.dto.api.MediaItemType.MOVIE, 1L)).thenReturn(true);
        when(ratingService.findScore(7L, mk.ukim.finki.wp.kino.dto.api.MediaItemType.MOVIE, 1L)).thenReturn(9);

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L, 7L);

        assertNotNull(result.getPersonal());
        assertTrue(result.getPersonal().isFavorite());
        assertEquals(9, result.getPersonal().getRating());
    }

    @Test
    void movieMetadataReturnsFullCastOrderedDeduplicatedCreditsAndExternalDetails() {
        var movie = TestDataFactory.createMovieDetails();
        movie.setImdbId(" tt0137523 ");
        movie.setSpokenLanguages(List.of(
                language(" English ", "English", "en"),
                language(null, "French", "fr"),
                language("English", "English", "en")));
        movie.setProductionCountries(List.of(
                country("United States", "US"),
                country(null, "GB"),
                country("United States", "US")));
        List<TmdbCastDto> cast = new ArrayList<>();
        for (long id = 1; id <= 15; id++) {
            cast.add(TestDataFactory.createCast(id, "Actor " + id, "Role " + id, "/actor.jpg"));
        }
        TmdbCreditsDto credits = new TmdbCreditsDto();
        credits.setCast(cast);
        credits.setCrew(List.of(
                crew(200L, " Director One ", "Director", "Directing"),
                crew(200L, "Duplicate Director", "Director", "Directing"),
                crew(201L, "Writer One", "Screenplay", "Writing"),
                crew(201L, "Writer One", "Writer", "Writing"),
                crew(202L, "Camera One", "Director of Photography", "Camera"),
                crew(203L, "Composer One", "Original Music Composer", "Sound"),
                crew(204L, "Editor One", "Editor", "Editing")));
        when(tmdbClient.getMovieDetails(1L)).thenReturn(movie);
        when(tmdbClient.getMovieCredits(1L)).thenReturn(credits);

        MediaDetailsDto result = mediaDetailsService.getMovieDetails(1L);

        assertEquals(15, result.getCast().size());
        assertEquals(1L, result.getCast().getFirst().getId());
        assertEquals(15L, result.getCast().getLast().getId());
        assertEquals(List.of("Director", "Writer", "Creator", "Cinematography", "Composer"),
                result.getCrew().stream().map(CrewGroupDto::role).toList());
        List<CrewDto> directors = members(result, "Director");
        assertEquals(1, directors.size());
        assertEquals(200L, directors.getFirst().id());
        assertEquals("Director One", directors.getFirst().name());
        assertEquals("Director", directors.getFirst().job());
        assertEquals("Directing", directors.getFirst().department());
        assertEquals("https://image.tmdb.org/t/p/w500/crew-200.jpg", directors.getFirst().profileUrl());
        assertEquals(List.of("Director One"), result.getDirectors());
        assertEquals(1, members(result, "Writer").size());
        assertEquals(201L, members(result, "Writer").getFirst().id());
        assertTrue(members(result, "Creator").isEmpty());
        assertEquals(202L, members(result, "Cinematography").getFirst().id());
        assertEquals(203L, members(result, "Composer").getFirst().id());
        assertEquals(120, result.getRuntimeMinutes());
        assertEquals(List.of("English", "French"), result.getSpokenLanguages());
        assertEquals(List.of("United States", "GB"), result.getProductionCountries());
        assertEquals("tt0137523", result.getImdbId());
    }

    @Test
    void tvUsesAggregateRolesAndJobsCreatedByExternalIdsAndEpisodeRuntime() {
        var tv = TestDataFactory.createTvDetails();
        tv.setEpisodeRunTime(java.util.Arrays.asList(null, 45, 60));
        tv.setCreatedBy(List.of(creator(300L, "Creator One"), creator(300L, "Duplicate"),
                creator(301L, "Creator Two")));
        TmdbExternalIdsDto externalIds = new TmdbExternalIdsDto();
        externalIds.setImdbId(" tt0903747 ");
        tv.setExternalIds(externalIds);

        TmdbCastDto aggregateCast = TestDataFactory.createCast(400L, "Aggregate Actor", null, null);
        aggregateCast.setRoles(List.of(role("Walter White"), role("Walter White"), role("Heisenberg")));
        TmdbCreditsDto credits = new TmdbCreditsDto();
        credits.setCast(List.of(aggregateCast));
        credits.setCrew(List.of(
                aggregateCrew(401L, "Aggregate Director", "Directing", "Director", "Director"),
                aggregateCrew(402L, "Aggregate Writer", "Writing", "Teleplay"),
                aggregateCrew(403L, "Aggregate Camera", "Camera", "Director of Photography"),
                aggregateCrew(404L, "Aggregate Composer", "Sound", "Original Music Composer"),
                aggregateCrew(405L, "Not The Creator", "Crew", "Creator")));
        when(tmdbClient.getTvDetails(2L)).thenReturn(tv);
        when(tmdbClient.getTvCredits(2L)).thenReturn(credits);

        MediaDetailsDto result = mediaDetailsService.getTvDetails(2L);

        assertEquals(1, result.getCast().size());
        assertEquals("Walter White, Heisenberg", result.getCast().getFirst().getCharacter());
        assertEquals(401L, members(result, "Director").getFirst().id());
        assertEquals(402L, members(result, "Writer").getFirst().id());
        assertEquals(403L, members(result, "Cinematography").getFirst().id());
        assertEquals(404L, members(result, "Composer").getFirst().id());
        List<CrewDto> creators = members(result, "Creator");
        assertEquals(List.of(300L, 301L), creators.stream().map(CrewDto::id).toList());
        assertEquals("Creator", creators.getFirst().job());
        assertNull(creators.getFirst().department());
        assertEquals("https://image.tmdb.org/t/p/w500/creator-300.jpg", creators.getFirst().profileUrl());
        assertEquals("Creator One", result.getCreator());
        assertEquals("tt0903747", result.getImdbId());
        assertEquals(45, result.getRuntimeMinutes());
        assertTrue(result.getSpokenLanguages().isEmpty());
        assertTrue(result.getProductionCountries().isEmpty());
    }

    @Test
    void nullCreditAndMetadataFieldsAreSafeForMoviesAndTv() {
        var movie = TestDataFactory.createMovieDetails();
        movie.setRuntime(null);
        movie.setImdbId(" ");
        movie.setSpokenLanguages(null);
        movie.setProductionCountries(null);
        when(tmdbClient.getMovieDetails(1L)).thenReturn(movie);
        when(tmdbClient.getMovieCredits(1L)).thenReturn(null);

        MediaDetailsDto movieResult = mediaDetailsService.getMovieDetails(1L);

        assertTrue(movieResult.getCast().isEmpty());
        assertEquals(5, movieResult.getCrew().size());
        assertTrue(movieResult.getCrew().stream().allMatch(group -> group.members().isEmpty()));
        assertTrue(movieResult.getSpokenLanguages().isEmpty());
        assertTrue(movieResult.getProductionCountries().isEmpty());
        assertNull(movieResult.getRuntimeMinutes());
        assertNull(movieResult.getImdbId());

        var tv = TestDataFactory.createTvDetails();
        tv.setCreatedBy(null);
        tv.setEpisodeRunTime(null);
        tv.setExternalIds(null);
        tv.setSpokenLanguages(null);
        tv.setProductionCountries(null);
        when(tmdbClient.getTvDetails(2L)).thenReturn(tv);
        when(tmdbClient.getTvCredits(2L)).thenReturn(null);

        MediaDetailsDto tvResult = mediaDetailsService.getTvDetails(2L);

        assertTrue(tvResult.getCast().isEmpty());
        assertEquals(5, tvResult.getCrew().size());
        assertTrue(tvResult.getCrew().stream().allMatch(group -> group.members().isEmpty()));
        assertNull(tvResult.getCreator());
        assertNull(tvResult.getRuntimeMinutes());
        assertNull(tvResult.getImdbId());
        assertTrue(tvResult.getSpokenLanguages().isEmpty());
        assertTrue(tvResult.getProductionCountries().isEmpty());
    }

    private static List<CrewDto> members(MediaDetailsDto details, String role) {
        return details.getCrew().stream()
                .filter(group -> group.role().equals(role))
                .findFirst()
                .orElseThrow()
                .members();
    }

    private static TmdbSpokenLanguageDto language(String name, String englishName, String iso) {
        TmdbSpokenLanguageDto language = new TmdbSpokenLanguageDto();
        language.setName(name);
        language.setEnglishName(englishName);
        language.setIsoCode(iso);
        return language;
    }

    private static TmdbProductionCountryDto country(String name, String iso) {
        TmdbProductionCountryDto country = new TmdbProductionCountryDto();
        country.setName(name);
        country.setIsoCode(iso);
        return country;
    }

    private static TmdbCreatorDto creator(Long id, String name) {
        TmdbCreatorDto creator = TestDataFactory.createCreator(name);
        creator.setId(id);
        creator.setProfilePath("/creator-" + id + ".jpg");
        return creator;
    }

    private static TmdbCrewDto crew(Long id, String name, String job, String department) {
        TmdbCrewDto crew = TestDataFactory.createCrew(id, name, job);
        crew.setDepartment(department);
        crew.setProfilePath("/crew-" + id + ".jpg");
        return crew;
    }

    private static TmdbCrewDto aggregateCrew(Long id, String name, String department, String... jobs) {
        TmdbCrewDto crew = crew(id, name, null, department);
        crew.setJobs(java.util.Arrays.stream(jobs).map(MediaDetailsServiceTest::job).toList());
        return crew;
    }

    private static TmdbCrewJobDto job(String value) {
        TmdbCrewJobDto job = new TmdbCrewJobDto();
        job.setJob(value);
        return job;
    }

    private static TmdbCastRoleDto role(String value) {
        TmdbCastRoleDto role = new TmdbCastRoleDto();
        role.setCharacter(value);
        return role;
    }
}
