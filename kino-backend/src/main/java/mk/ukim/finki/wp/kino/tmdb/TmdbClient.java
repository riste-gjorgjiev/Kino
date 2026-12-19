package mk.ukim.finki.wp.kino.tmdb;

import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMovieDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbMultiSearchDto;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbPagedResponse;
import mk.ukim.finki.wp.kino.dto.tmdb.TmdbTvDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbSeasonDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbTvDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbCreditsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbGenreListDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbKeywordsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbVideoResponseDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonMovieCreditDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonTvCreditDto;
import mk.ukim.finki.wp.kino.service.BrowseQuery;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class TmdbClient {
    private static final ParameterizedTypeReference<TmdbPagedResponse<TmdbMovieDto>> MOVIE_PAGE_TYPE =
            new ParameterizedTypeReference<>() {};
    private static final ParameterizedTypeReference<TmdbPagedResponse<TmdbTvDto>> TV_PAGE_TYPE =
            new ParameterizedTypeReference<>() {};
    private static final ParameterizedTypeReference<TmdbPagedResponse<TmdbMultiSearchDto>> TMDB_MULTI_SEARCH =
            new ParameterizedTypeReference<>() {};
    private static final ParameterizedTypeReference<TmdbVideoResponseDto> TMDB_VIDEO_RESPONSE =
            new ParameterizedTypeReference<>() {};
    private static final ParameterizedTypeReference<TmdbKeywordsDto> TMDB_KEYWORDS_TYPE =
            new ParameterizedTypeReference<>() {};

    private final RestClient restClient;
    private final String apiKey;
    private final String language;

    public TmdbClient(RestClient restClient, @Value("${tmdb.api-key}") String apiKey, @Value("${tmdb.language}") String language) {
        this.restClient = restClient;
        this.apiKey = apiKey;
        this.language = language;
    }

    private static int normalizePage(int page) {
        return Math.max(page, 1);
    }

    private static String normalizeWindow(String window) {
        return "week".equals(window) ? "week" : "day";
    }

    private static int normalizeDiscoverPage(int page) {
        return Math.min(500, normalizePage(page));
    }

    private static Integer voteCountGuard(BrowseQuery query) {
        return query.voteCountGte() != null ? query.voteCountGte()
                : ("vote_average.desc".equals(query.sortBy()) ? 50 : null);
    }

    public TmdbPagedResponse<TmdbMovieDto> getTrendingMovies(String window, int page){
        int finalPage = normalizePage(page);
        String finalWindow = normalizeWindow(window);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/trending/movie/{window}")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build(finalWindow))
                .retrieve()
                .body(MOVIE_PAGE_TYPE);
    }
    public TmdbPagedResponse<TmdbTvDto> getTrendingTvShows(String window, int page){
        int finalPage = normalizePage(page);
        String finalWindow = normalizeWindow(window);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/trending/tv/{window}")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build(finalWindow))
                .retrieve()
                .body(TV_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbMovieDto> getPopularMovies(int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/popular")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(MOVIE_PAGE_TYPE);
    }
    public TmdbPagedResponse<TmdbTvDto> getPopularTvShows(int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/popular")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(TV_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbMovieDto> getTopRatedMovies(int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/top_rated")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(MOVIE_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbTvDto> getTopRatedTvShows(int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/top_rated")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(TV_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbMovieDto> getUpcomingMovies(int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/upcoming")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(MOVIE_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbTvDto> getAiringTvShows(int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/on_the_air")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(TV_PAGE_TYPE);
    }

    /** Server-side movie discover with an already normalized query. */
    public TmdbPagedResponse<TmdbMovieDto> discoverMovies(BrowseQuery query) {
        return restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/discover/movie")
                            .queryParam("api_key", apiKey)
                            .queryParam("language", language)
                            .queryParam("page", normalizeDiscoverPage(query.page()))
                            .queryParam("sort_by", query.sortBy() == null ? "popularity.desc" : query.sortBy());
                    if (query.genreId() != null) {
                        uriBuilder.queryParam("with_genres", query.genreId());
                    }
                    if (query.minRating() != null) {
                        uriBuilder.queryParam("vote_average.gte", query.minRating());
                    }
                    if (voteCountGuard(query) != null) {
                        uriBuilder.queryParam("vote_count.gte", voteCountGuard(query));
                    }
                    if (query.dateFrom() != null) {
                        uriBuilder.queryParam("primary_release_date.gte", query.dateFrom());
                    }
                    if (query.dateTo() != null) {
                        uriBuilder.queryParam("primary_release_date.lte", query.dateTo());
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(MOVIE_PAGE_TYPE);
    }

    /** Server-side TV discover; TV dates use first_air_date, except on-the-air. */
    public TmdbPagedResponse<TmdbTvDto> discoverTvShows(BrowseQuery query) {
        return restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/discover/tv")
                            .queryParam("api_key", apiKey)
                            .queryParam("language", language)
                            .queryParam("page", normalizeDiscoverPage(query.page()))
                            .queryParam("sort_by", query.sortBy() == null ? "popularity.desc" : query.sortBy());
                    if (query.genreId() != null) {
                        uriBuilder.queryParam("with_genres", query.genreId());
                    }
                    if (query.minRating() != null) {
                        uriBuilder.queryParam("vote_average.gte", query.minRating());
                    }
                    if (voteCountGuard(query) != null) {
                        uriBuilder.queryParam("vote_count.gte", voteCountGuard(query));
                    }
                    if (query.dateFrom() != null) {
                        uriBuilder.queryParam("first_air_date.gte", query.dateFrom());
                    }
                    if (query.dateTo() != null) {
                        uriBuilder.queryParam("first_air_date.lte", query.dateTo());
                    }
                    if (query.airDateFrom() != null) {
                        uriBuilder.queryParam("air_date.gte", query.airDateFrom());
                    }
                    if (query.airDateTo() != null) {
                        uriBuilder.queryParam("air_date.lte", query.airDateTo());
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(TV_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbMovieDto> getDiscoverMovies(BrowseQuery query) {
        return discoverMovies(query);
    }

    public TmdbPagedResponse<TmdbTvDto> getDiscoverTvShows(BrowseQuery query) {
        return discoverTvShows(query);
    }

    public TmdbGenreListDto getMovieGenres() {
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/genre/movie/list")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build())
                .retrieve()
                .body(TmdbGenreListDto.class);
    }

    public TmdbGenreListDto getTvGenres() {
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/genre/tv/list")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build())
                .retrieve()
                .body(TmdbGenreListDto.class);
    }

    public TmdbPagedResponse<TmdbMovieDto> searchMovies(String query, int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/search/movie")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("query", query)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(MOVIE_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbTvDto> searchTvShows(String query, int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/search/tv")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("query", query)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(TV_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbMultiSearchDto> searchMulti(String query, int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/search/multi")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("query", query)
                        .queryParam("page", finalPage)
                        .build())
                .retrieve()
                .body(TMDB_MULTI_SEARCH);
    }

    public TmdbMovieDetailsDto getMovieDetails(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/{id}")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TmdbMovieDetailsDto.class);
    }

    public TmdbTvDetailsDto getTvDetails(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/{id}")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("append_to_response", "external_ids")
                        .build(id))
                .retrieve()
                .body(TmdbTvDetailsDto.class);
    }
    public TmdbCreditsDto getMovieCredits(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/{id}/credits")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TmdbCreditsDto.class);
    }
    public TmdbCreditsDto getTvCredits(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/{id}/aggregate_credits")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TmdbCreditsDto.class);
    }
    public TmdbVideoResponseDto getMovieVideos(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/{id}/videos")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TMDB_VIDEO_RESPONSE);
    }
    public TmdbVideoResponseDto getTvVideos(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/{id}/videos")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TMDB_VIDEO_RESPONSE);
    }

    public TmdbKeywordsDto getMovieKeywords(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/{id}/keywords")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TMDB_KEYWORDS_TYPE);
    }

    public TmdbKeywordsDto getTvKeywords(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/{id}/keywords")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TMDB_KEYWORDS_TYPE);
    }

    public TmdbPagedResponse<TmdbMovieDto> getMovieRecommendations(long id, int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/{id}/recommendations")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build(id))
                .retrieve()
                .body(MOVIE_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbMovieDto> getMovieSimilar(long id, int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/movie/{id}/similar")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build(id))
                .retrieve()
                .body(MOVIE_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbTvDto> getTvRecommendations(long id, int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/{id}/recommendations")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build(id))
                .retrieve()
                .body(TV_PAGE_TYPE);
    }

    public TmdbPagedResponse<TmdbTvDto> getTvSimilar(long id, int page){
        int finalPage = normalizePage(page);
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/{id}/similar")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .queryParam("page", finalPage)
                        .build(id))
                .retrieve()
                .body(TV_PAGE_TYPE);
    }

    public TmdbSeasonDetailsDto getTvSeasonDetails(long tvId, int seasonNumber){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tv/{id}/season/{seasonNumber}")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(tvId, seasonNumber))
                .retrieve()
                .body(TmdbSeasonDetailsDto.class);
    }

    public TmdbPersonDetailsDto getPersonDetails(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/person/{id}")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TmdbPersonDetailsDto.class);
    }

    public TmdbPersonMovieCreditDto getPersonMovieCredits(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/person/{id}/movie_credits")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TmdbPersonMovieCreditDto.class);
    }

    public TmdbPersonTvCreditDto getPersonTvCredits(long id){
        return restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/person/{id}/tv_credits")
                        .queryParam("api_key", apiKey)
                        .queryParam("language", language)
                        .build(id))
                .retrieve()
                .body(TmdbPersonTvCreditDto.class);
    }
}
