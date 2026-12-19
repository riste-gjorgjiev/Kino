package mk.ukim.finki.wp.kino.service;

import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PersonCreditDto;
import mk.ukim.finki.wp.kino.dto.api.PersonCreditRoleDto;
import mk.ukim.finki.wp.kino.dto.api.PersonDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonMovieCastDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonMovieCrewDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonMovieCreditDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonTvCastDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonTvCrewDto;
import mk.ukim.finki.wp.kino.dto.tmdb.person.TmdbPersonTvCreditDto;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

@Service
public class PersonService {
    private static final Comparator<PersonCreditDto> CREDIT_ORDER =
            Comparator.comparing(PersonCreditDto::getDate,
                            Comparator.nullsLast(Comparator.reverseOrder()))
                    .thenComparing(PersonCreditDto::getPopularity,
                            Comparator.nullsLast(Comparator.reverseOrder()))
                    .thenComparing(PersonCreditDto::getTitle,
                            Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(credit -> credit.getMediaType() == null
                                    ? null : credit.getMediaType().name(),
                            Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(PersonCreditDto::getId,
                            Comparator.nullsLast(Comparator.naturalOrder()));

    private final TmdbClient tmdbClient;
    private final ImageUrlBuilder imageUrlBuilder;

    public PersonService(TmdbClient tmdbClient, ImageUrlBuilder imageUrlBuilder) {
        this.tmdbClient = tmdbClient;
        this.imageUrlBuilder = imageUrlBuilder;
    }

    public PersonDetailsDto getPersonDetails(long id) {
        TmdbPersonDetailsDto person = tmdbClient.getPersonDetails(id);
        TmdbPersonMovieCreditDto movieCredits = safeCall(() -> tmdbClient.getPersonMovieCredits(id));
        TmdbPersonTvCreditDto tvCredits = safeCall(() -> tmdbClient.getPersonTvCredits(id));

        List<PersonCreditDto> credits = buildCredits(movieCredits, tvCredits);

        PersonDetailsDto dto = new PersonDetailsDto();
        dto.setId(person.getId());
        dto.setName(person.getName());
        dto.setBiography(blankToNull(person.getBiography()));
        dto.setProfileUrl(imageUrlBuilder.build(person.getProfilePath()));
        dto.setBirthday(blankToNull(person.getBirthday()));
        dto.setDeathday(blankToNull(person.getDeathday()));
        dto.setPlaceOfBirth(blankToNull(person.getPlaceOfBirth()));
        dto.setAlsoKnownAs(person.getAlsoKnownAs() != null ? person.getAlsoKnownAs() : List.of());
        dto.setKnownForDepartment(blankToNull(person.getKnownForDepartment()));
        dto.setCredits(credits);

        return dto;
    }

    private List<PersonCreditDto> buildCredits(TmdbPersonMovieCreditDto movieCredits,
                                                TmdbPersonTvCreditDto tvCredits) {
        Map<CreditKey, CreditAccumulator> credits = new LinkedHashMap<>();

        if (movieCredits != null && movieCredits.getCast() != null) {
            for (TmdbPersonMovieCastDto movie : movieCredits.getCast()) {
                if (movie == null) continue;
                addCredit(credits, movie.getId(), MediaType.MOVIE, movie.getTitle(),
                        movie.getPosterPath(), movie.getReleaseDate(), movie.getVoteAverage(),
                        movie.getPopularity(), movie.getCreditId(), PersonCreditRoleDto.CAST,
                        movie.getCharacter(), null, null);
            }
        }
        if (movieCredits != null && movieCredits.getCrew() != null) {
            for (TmdbPersonMovieCrewDto movie : movieCredits.getCrew()) {
                if (movie == null) continue;
                addCredit(credits, movie.getId(), MediaType.MOVIE, movie.getTitle(),
                        movie.getPosterPath(), movie.getReleaseDate(), movie.getVoteAverage(),
                        movie.getPopularity(), movie.getCreditId(), PersonCreditRoleDto.CREW,
                        null, movie.getDepartment(), movie.getJob());
            }
        }
        if (tvCredits != null && tvCredits.getCast() != null) {
            for (TmdbPersonTvCastDto tv : tvCredits.getCast()) {
                if (tv == null) continue;
                addCredit(credits, tv.getId(), MediaType.TV, tv.getName(),
                        tv.getPosterPath(), tv.getFirstAirDate(), tv.getVoteAverage(),
                        tv.getPopularity(), tv.getCreditId(), PersonCreditRoleDto.CAST,
                        tv.getCharacter(), null, null);
            }
        }
        if (tvCredits != null && tvCredits.getCrew() != null) {
            for (TmdbPersonTvCrewDto tv : tvCredits.getCrew()) {
                if (tv == null) continue;
                addCredit(credits, tv.getId(), MediaType.TV, tv.getName(),
                        tv.getPosterPath(), tv.getFirstAirDate(), tv.getVoteAverage(),
                        tv.getPopularity(), tv.getCreditId(), PersonCreditRoleDto.CREW,
                        null, tv.getDepartment(), tv.getJob());
            }
        }

        return credits.entrySet().stream()
                .map(entry -> entry.getValue().toDto(entry.getKey()))
                .sorted(CREDIT_ORDER)
                .toList();
    }

    private void addCredit(Map<CreditKey, CreditAccumulator> credits, Long id, MediaType mediaType,
                           String title, String posterPath, String date, Double rating, Double popularity,
                           String creditId, String roleType, String character,
                           String department, String job) {
        if (id == null) return;

        CreditKey key = new CreditKey(mediaType, id);
        CreditAccumulator credit = credits.computeIfAbsent(key, ignored -> new CreditAccumulator());
        credit.mergeMetadata(blankToNull(title), imageUrlBuilder.build(posterPath), blankToNull(date),
                rating, popularity);
        credit.addRole(new PersonCreditRoleDto(blankToNull(creditId), roleType, blankToNull(character),
                blankToNull(department), blankToNull(job)));
    }

    private String blankToNull(String s) {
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

    private record CreditKey(MediaType mediaType, Long id) {
    }

    private record RoleKey(String creditId, String type, String character,
                           String department, String job) {
        private static RoleKey from(PersonCreditRoleDto role) {
            if (role.getCreditId() != null) {
                return new RoleKey(role.getCreditId(), null, null, null, null);
            }
            return new RoleKey(null, role.getType(), role.getCharacter(),
                    role.getDepartment(), role.getJob());
        }
    }

    private static final class CreditAccumulator {
        private String title;
        private String posterUrl;
        private String date;
        private Double rating;
        private Double popularity;
        private final Map<RoleKey, PersonCreditRoleDto> roles = new LinkedHashMap<>();

        private void mergeMetadata(String candidateTitle, String candidatePosterUrl, String candidateDate,
                                   Double candidateRating, Double candidatePopularity) {
            if (title == null) title = candidateTitle;
            if (posterUrl == null) posterUrl = candidatePosterUrl;
            if (date == null) date = candidateDate;
            if (rating == null) rating = candidateRating;
            if (candidatePopularity != null && (popularity == null
                    || Double.compare(candidatePopularity, popularity) > 0)) {
                popularity = candidatePopularity;
            }
        }

        private void addRole(PersonCreditRoleDto role) {
            roles.putIfAbsent(RoleKey.from(role), role);
        }

        private PersonCreditDto toDto(CreditKey key) {
            return new PersonCreditDto(key.id(), key.mediaType(), title, posterUrl, rating, date,
                    null, popularity, List.copyOf(roles.values()));
        }
    }
}
