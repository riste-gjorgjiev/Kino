package mk.ukim.finki.wp.kino.auth;

import mk.ukim.finki.wp.kino.auth.service.JwtService;
import mk.ukim.finki.wp.kino.config.JwtProperties;
import mk.ukim.finki.wp.kino.user.entity.User;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class JwtServiceTest {

    private static final JwtProperties PROPERTIES =
            new JwtProperties("unit-test-secret-that-is-at-least-32-characters", java.time.Duration.ofMinutes(15), java.time.Duration.ofDays(30));

    private final JwtService jwtService = new JwtService(PROPERTIES);
    private final User user = new User("Riste@Example.com", "$2a$10$hash", "Riste");

    @Test
    void issue_thenParse_returnsClaims() {
        user.setId(7L);

        var issued = jwtService.issue(user, Instant.now());
        var claims = jwtService.parse(issued.token());

        assertThat(claims).isPresent();
        assertThat(claims.get().getSubject()).isEqualTo("7");
        assertThat(claims.get().get("email", String.class)).isEqualTo("Riste@Example.com");
        assertThat(claims.get().get("role", String.class)).isEqualTo("USER");
    }

    @Test
    void parse_rejectsTamperedToken() {
        user.setId(1L);
        String token = jwtService.issue(user, Instant.now()).token();
        String tampered = token.substring(0, token.length() - 4) + "AAAA";

        assertThat(jwtService.parse(tampered)).isEmpty();
    }

    @Test
    void parse_rejectsTokenSignedWithAnotherSecret() {
        JwtService other = new JwtService(
                new JwtProperties("another-unit-test-secret-at-least-32-chars", java.time.Duration.ofMinutes(15), java.time.Duration.ofDays(30)));
        user.setId(1L);

        assertThat(jwtService.parse(other.issue(user, Instant.now()).token())).isEmpty();
    }

    @Test
    void parse_rejectsExpiredToken() {
        user.setId(1L);
        String token = jwtService.issue(user, Instant.now().minus(java.time.Duration.ofHours(2))).token();

        assertThat(jwtService.parse(token)).isEmpty();
    }

    @Test
    void parse_rejectsGarbage() {
        assertThat(jwtService.parse("not-a-jwt")).isEmpty();
        assertThat(jwtService.parse("")).isEmpty();
    }
}
