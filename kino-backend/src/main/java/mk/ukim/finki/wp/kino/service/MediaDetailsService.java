package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.api.CrewDto;
import mk.ukim.finki.wp.kino.dto.api.CrewGroupDto;
import mk.ukim.finki.wp.kino.dto.api.MediaCardDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.api.CastDto;
import mk.ukim.finki.wp.kino.dto.api.KeywordDto;
import mk.ukim.finki.wp.kino.dto.api.MediaDetailsDto;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbTvDetailsDto;
import mk.ukim.finki.wp.kino.dto.api.VideoDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCastDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCastRoleDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreatorDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreditsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCrewDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCrewJobDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbExternalIdsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbKeywordDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbKeywordsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbProductionCountryDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbSpokenLanguageDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbVideoDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbVideoResponseDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import mk.ukim.finki.wp.kino.watchlist.WatchlistService;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.personal.PersonalStateService;
import org.springframework.beans.factory.annotation.Autowired;
import mk.ukim.finki.wp.kino.favorites.FavoriteService;
import mk.ukim.finki.wp.kino.ratings.RatingService;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Supplier;

@Service

public class MediaDetailsService {
    private static final int RECOMMENDATIONS_LIMIT = 12;
    private static final List<String> CREW_GROUPS =
            List.of("Director", "Writer", "Creator", "Cinematography", "Composer");
    private static final Set<String> WRITER_JOBS =
            Set.of("writer", "screenplay", "story", "teleplay", "adaptation", "author", "characters", "novel");

    private final TmdbClient tmdbClient;
    private final ImageUrlBuilder imageUrlBuilder;
    private final WatchlistService watchlistService;
    private final FavoriteService favoriteService;
    private final RatingService ratingService;

    @Autowired(required = false)
    private PersonalStateService personalStateService;

    public MediaDetailsService(TmdbClient tmdbClient, ImageUrlBuilder imageUrlBuilder,
                               WatchlistService watchlistService, FavoriteService favoriteService,
                               RatingService ratingService) {
        this.tmdbClient = tmdbClient;
        this.imageUrlBuilder = imageUrlBuilder;
        this.watchlistService = watchlistService;
        this.favoriteService = favoriteService;
        this.ratingService = ratingService;
    }


    public MediaDetailsDto getMovieDetails(long id){
        return getMovieDetails(id, null);
    }

    public MediaDetailsDto getMovieDetails(long id, Long viewerId){
        TmdbMovieDetailsDto movie = tmdbClient.getMovieDetails(id);
        TmdbCreditsDto credits = tmdbClient.getMovieCredits(id);
        TmdbVideoResponseDto videos = tmdbClient.getMovieVideos(id);
        TmdbKeywordsDto keywords = safeCall(() -> tmdbClient.getMovieKeywords(id));
        TmdbPagedResponse<TmdbMovieDto> recommendations = safeCall(() -> tmdbClient.getMovieRecommendations(id, 1));
        TmdbPagedResponse<TmdbMovieDto> similar = safeCall(() -> tmdbClient.getMovieSimilar(id, 1));

        List<CrewGroupDto> crew = mapCrew(credits, null);
        List<CrewDto> directorCredits = members(crew, "Director");
        List<VideoDto> mappedVideos = mapVideos(videos);
        List<KeywordDto> mappedKeywords = mapKeywords(keywords);
        List<MediaCardDto> mappedRecommendations = buildMovieRecommendations(recommendations, similar);

        MediaDetailsDto dto = new MediaDetailsDto();

        dto.setId(movie.getId());
        dto.setMediaType(MediaType.MOVIE);
        dto.setTitle(movie.getTitle());
        dto.setTagline(blankToNull(movie.getTagline()));
        dto.setOverview(blankToNull(movie.getOverview()));
        dto.setPosterUrl(imageUrlBuilder.build(movie.getPosterPath()));
        dto.setBackdropUrl(imageUrlBuilder.build(movie.getBackdropPath()));
        dto.setRating(movie.getVoteAverage());
        dto.setDate(blankToNull(movie.getReleaseDate()));
        dto.setGenres(mapGenres(movie.getGenres()));
        dto.setRuntimeMinutes(movie.getRuntime());
        dto.setStatus(blankToNull(movie.getStatus()));
        dto.setOriginalLanguage(blankToNull(movie.getOriginalLanguage()));
        dto.setSpokenLanguages(mapSpokenLanguages(movie.getSpokenLanguages()));
        dto.setProductionCountries(mapProductionCountries(movie.getProductionCountries()));
        dto.setImdbId(blankToNull(movie.getImdbId()));
        dto.setCreator(null);
        dto.setDirectors(names(directorCredits));
        dto.setCrew(crew);
        dto.setCast(mapCast(credits));
        dto.setVideos(mappedVideos);
        dto.setKeywords(mappedKeywords);
        dto.setRecommendations(mappedRecommendations);
        dto.setPersonal(personalState(viewerId, MediaItemType.MOVIE, id));

        return dto;
    }

    public MediaDetailsDto getTvDetails(long id){
        return getTvDetails(id, null);
    }

    public MediaDetailsDto getTvDetails(long id, Long viewerId){
        TmdbTvDetailsDto tv = tmdbClient.getTvDetails(id);
        TmdbCreditsDto credits = tmdbClient.getTvCredits(id);
        TmdbVideoResponseDto videos = tmdbClient.getTvVideos(id);
        TmdbKeywordsDto keywords = safeCall(() -> tmdbClient.getTvKeywords(id));
        TmdbPagedResponse<TmdbTvDto> recommendations = safeCall(() -> tmdbClient.getTvRecommendations(id, 1));
        TmdbPagedResponse<TmdbTvDto> similar = safeCall(() -> tmdbClient.getTvSimilar(id, 1));

        List<CrewGroupDto> crew = mapCrew(credits, tv.getCreatedBy());
        List<CrewDto> directorCredits = members(crew, "Director");
        List<CrewDto> creatorCredits = members(crew, "Creator");
        Integer episodeRuntime = extractFirstRuntime(tv.getEpisodeRunTime());
        List<VideoDto> mappedVideos = mapVideos(videos);
        List<KeywordDto> mappedKeywords = mapKeywords(keywords);
        List<MediaCardDto> mappedRecommendations = buildTvRecommendations(recommendations, similar);

        MediaDetailsDto dto = new MediaDetailsDto();

        dto.setId(tv.getId());
        dto.setMediaType(MediaType.TV);
        dto.setTitle(tv.getName());
        dto.setTagline(blankToNull(tv.getTagline()));
        dto.setOverview(blankToNull(tv.getOverview()));
        dto.setPosterUrl(imageUrlBuilder.build(tv.getPosterPath()));
        dto.setBackdropUrl(imageUrlBuilder.build(tv.getBackdropPath()));
        dto.setRating(tv.getVoteAverage());
        dto.setDate(blankToNull(tv.getFirstAirDate()));
        dto.setGenres(mapGenres(tv.getGenres()));
        dto.setRuntimeMinutes(episodeRuntime);
        dto.setStatus(blankToNull(tv.getStatus()));
        dto.setOriginalLanguage(blankToNull(tv.getOriginalLanguage()));
        dto.setSpokenLanguages(mapSpokenLanguages(tv.getSpokenLanguages()));
        dto.setProductionCountries(mapProductionCountries(tv.getProductionCountries()));
        dto.setImdbId(externalImdbId(tv.getExternalIds()));
        dto.setCreator(creatorCredits.isEmpty() ? null : creatorCredits.getFirst().name());
        dto.setDirectors(names(directorCredits));
        dto.setCrew(crew);
        dto.setCast(mapCast(credits));
        dto.setVideos(mappedVideos);
        dto.setKeywords(mappedKeywords);
        dto.setRecommendations(mappedRecommendations);
        dto.setPersonal(personalState(viewerId, MediaItemType.TV, id));

        return dto;
    }

    /**
     * Null for anonymous callers; otherwise one indexed existence check per feature.
     */
    private PersonalStateDto personalState(Long viewerId, MediaItemType type, long tmdbId) {
        if (viewerId == null) {
            return null;
        }
        if (personalStateService != null) {
            return personalStateService.get(viewerId, MediaTarget.of(type, tmdbId, null, null));
        }
        return new PersonalStateDto(
                watchlistService.isSaved(viewerId, type, tmdbId),
                favoriteService.isFavorite(viewerId, type, tmdbId),
                ratingService.findScore(viewerId, type, tmdbId));
    }

    private List<String> mapGenres(List<TmdbGenreDto> genres){
        if (genres == null) return List.of();
        return genres.stream()
                .filter(Objects::nonNull)
                .map(TmdbGenreDto::getName)
                .filter(Objects::nonNull)
                .toList();
    }

    private List<CrewGroupDto> mapCrew(TmdbCreditsDto credits, List<TmdbCreatorDto> creators) {
        Map<String, List<CrewDto>> groups = new LinkedHashMap<>();
        Map<String, Set<String>> seen = new LinkedHashMap<>();
        for (String group : CREW_GROUPS) {
            groups.put(group, new ArrayList<>());
            seen.put(group, new HashSet<>());
        }

        if (credits != null && credits.getCrew() != null) {
            for (TmdbCrewDto member : credits.getCrew()) {
                if (member == null) continue;
                for (String job : jobs(member)) {
                    String group = crewGroup(member.getDepartment(), job);
                    if (group != null) {
                        addCredit(groups, seen, group, member.getId(), member.getName(), job,
                                member.getDepartment(), imageUrlBuilder.build(member.getProfilePath()));
                    }
                }
            }
        }
        if (creators != null) {
            for (TmdbCreatorDto creator : creators) {
                if (creator != null) {
                    addCredit(groups, seen, "Creator", creator.getId(), creator.getName(), "Creator",
                            null, imageUrlBuilder.build(creator.getProfilePath()));
                }
            }
        }

        List<CrewGroupDto> result = new ArrayList<>(CREW_GROUPS.size());
        for (String role : CREW_GROUPS) {
            result.add(new CrewGroupDto(role, groups.get(role)));
        }
        return result;
    }

    private static Set<String> jobs(TmdbCrewDto member) {
        Set<String> jobs = new LinkedHashSet<>();
        String directJob = blankToNull(member.getJob());
        if (directJob != null) jobs.add(directJob);
        if (member.getJobs() != null) {
            for (TmdbCrewJobDto aggregateJob : member.getJobs()) {
                if (aggregateJob == null) continue;
                String job = blankToNull(aggregateJob.getJob());
                if (job != null) jobs.add(job);
            }
        }
        return jobs;
    }

    private static String crewGroup(String department, String job) {
        String normalizedJob = job.toLowerCase(Locale.ROOT);
        String normalizedDepartment = department == null ? "" : department.toLowerCase(Locale.ROOT);
        if (normalizedJob.equals("director")) return "Director";
        if (normalizedDepartment.equals("writing") || WRITER_JOBS.contains(normalizedJob)) return "Writer";
        if (normalizedJob.equals("director of photography") || normalizedJob.equals("cinematography")) {
            return "Cinematography";
        }
        if (normalizedJob.contains("composer") || normalizedJob.equals("music")) return "Composer";
        return null;
    }

    private static void addCredit(Map<String, List<CrewDto>> groups,
                                  Map<String, Set<String>> seen, String group,
                                  Long id, String name, String job, String department, String profileUrl) {
        String normalizedName = blankToNull(name);
        if (normalizedName == null) return;
        String key = id != null ? "id:" + id : "name:" + normalizedName.toLowerCase(Locale.ROOT);
        if (!seen.get(group).add(key)) return;
        groups.get(group).add(new CrewDto(id, normalizedName, blankToNull(job),
                blankToNull(department), blankToNull(profileUrl)));
    }

    private static List<CrewDto> members(List<CrewGroupDto> groups, String role) {
        return groups.stream()
                .filter(group -> group.role().equals(role))
                .findFirst()
                .map(CrewGroupDto::members)
                .orElse(List.of());
    }

    private static List<String> names(List<CrewDto> credits) {
        return credits.stream().map(CrewDto::name).toList();
    }

    /** Full cast in TMDB order; the UI owns any visual collapse/Show All behavior. */
    private List<CastDto> mapCast(TmdbCreditsDto credits) {
        if (credits == null || credits.getCast() == null) return List.of();

        return credits.getCast().stream()
                .filter(Objects::nonNull)
                .map(c -> new CastDto(
                        c.getId(),
                        c.getName(),
                        character(c),
                        imageUrlBuilder.build(c.getProfilePath())
                ))
                .toList();
    }

    private String character(TmdbCastDto cast) {
        String direct = blankToNull(cast.getCharacter());
        if (direct != null || cast.getRoles() == null) return direct;
        List<String> roles = cast.getRoles().stream()
                .filter(Objects::nonNull)
                .map(TmdbCastRoleDto::getCharacter)
                .map(MediaDetailsService::blankToNull)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        return roles.isEmpty() ? null : String.join(", ", roles);
    }

    private List<String> mapSpokenLanguages(List<TmdbSpokenLanguageDto> languages) {
        if (languages == null) return List.of();
        return languages.stream()
                .filter(Objects::nonNull)
                .map(language -> {
                    String name = blankToNull(language.getName());
                    if (name != null) return name;
                    name = blankToNull(language.getEnglishName());
                    return name != null ? name : blankToNull(language.getIsoCode());
                })
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }

    private List<String> mapProductionCountries(List<TmdbProductionCountryDto> countries) {
        if (countries == null) return List.of();
        return countries.stream()
                .filter(Objects::nonNull)
                .map(country -> {
                    String name = blankToNull(country.getName());
                    return name != null ? name : blankToNull(country.getIsoCode());
                })
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }

    private String externalImdbId(TmdbExternalIdsDto externalIds) {
        return externalIds == null ? null : blankToNull(externalIds.getImdbId());
    }

    private Integer extractFirstRuntime(List<Integer> runtimes){
        if (runtimes == null) return null;
        return runtimes.stream().filter(Objects::nonNull).findFirst().orElse(null);
    }

    private List<VideoDto> mapVideos(TmdbVideoResponseDto response) {
        if (response == null || response.getResults() == null) {
            return List.of();
        }

        return response.getResults().stream()
                .filter(Objects::nonNull)
                .filter(v -> Objects.nonNull(v.getSite())
                        && v.getSite().equalsIgnoreCase("YouTube")
                        && Objects.nonNull(v.getType())
                        && isAllowedVideoType(v.getType()))
                .sorted(Comparator.comparing(TmdbVideoDto::isOfficial).reversed()
                        .thenComparing(Comparator.comparingInt((TmdbVideoDto v) -> videoTypePriority(v.getType())))
                        .thenComparing(TmdbVideoDto::getPublishedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(12)
                .map(v -> new VideoDto(
                        v.getId(),
                        v.getKey(),
                        v.getName(),
                        v.getSite(),
                        v.getType(),
                        v.isOfficial(),
                        v.getPublishedAt()
                ))
                .toList();
    }

    private boolean isAllowedVideoType(String type) {
        return type.equalsIgnoreCase("Trailer")
                || type.equalsIgnoreCase("Teaser")
                || type.equalsIgnoreCase("Clip")
                || type.equalsIgnoreCase("Featurette");
    }

    private int videoTypePriority(String type) {
        if (type == null) return Integer.MAX_VALUE;
        return switch (type.toLowerCase()) {
            case "trailer" -> 0;
            case "teaser" -> 1;
            case "featurette" -> 2;
            case "clip" -> 3;
            default -> Integer.MAX_VALUE;
        };
    }

    private static String blankToNull(String s){
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    private <T> T safeCall(Supplier<T> call) {
        try {
            return call.get();
        } catch (Exception e) {
            return null;
        }
    }

    private List<KeywordDto> mapKeywords(TmdbKeywordsDto response) {
        if (response == null) return List.of();
        return response.getAllKeywords().stream()
                .filter(Objects::nonNull)
                .filter(k -> k.getName() != null && !k.getName().isBlank())
                .map(k -> {
                    KeywordDto dto = new KeywordDto();
                    dto.setId(k.getId());
                    dto.setName(k.getName().trim());
                    return dto;
                })
                .toList();
    }

    private List<MediaCardDto> buildMovieRecommendations(TmdbPagedResponse<TmdbMovieDto> recommendations,
                                                         TmdbPagedResponse<TmdbMovieDto> similar) {
        return mergeRecommendations(
                recommendations,
                similar,
                MediaType.MOVIE,
                TmdbMovieDto::getId,
                TmdbMovieDto::getTitle,
                TmdbMovieDto::getVoteAverage,
                TmdbMovieDto::getPosterPath,
                TmdbMovieDto::getReleaseDate
        );
    }

    private List<MediaCardDto> buildTvRecommendations(TmdbPagedResponse<TmdbTvDto> recommendations,
                                                      TmdbPagedResponse<TmdbTvDto> similar) {
        return mergeRecommendations(
                recommendations,
                similar,
                MediaType.TV,
                TmdbTvDto::getId,
                TmdbTvDto::getName,
                TmdbTvDto::getVoteAverage,
                TmdbTvDto::getPosterPath,
                TmdbTvDto::getFirstAirDate
        );
    }

    /**
     * Merges TMDB recommendations and "similar" titles into a single de-duplicated
     * list, with recommendations taking priority over similar titles.
     */
    private <T> List<MediaCardDto> mergeRecommendations(
            TmdbPagedResponse<T> recommendations,
            TmdbPagedResponse<T> similar,
            MediaType mediaType,
            Function<T, Long> id,
            Function<T, String> title,
            Function<T, Double> rating,
            Function<T, String> posterPath,
            Function<T, String> date
    ) {
        List<MediaCardDto> merged = new ArrayList<>();
        Set<Long> seen = new HashSet<>();

        for (TmdbPagedResponse<T> page : new TmdbPagedResponse[]{recommendations, similar}) {
            if (page == null || page.getResults() == null) continue;
            page.getResults().stream()
                    .filter(t -> id.apply(t) != null)
                    .filter(t -> seen.add(id.apply(t)))
                    .map(t -> new MediaCardDto(
                            id.apply(t),
                            mediaType,
                            title.apply(t),
                            imageUrlBuilder.build(posterPath.apply(t)),
                            rating.apply(t),
                            date.apply(t)))
                    .forEach(merged::add);
        }

        return merged.stream().limit(RECOMMENDATIONS_LIMIT).toList();
    }
}
