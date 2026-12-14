package mk.ukim.finki.wp.kino.auth;

import mk.ukim.finki.wp.kino.auth.service.RefreshTokenService;
import mk.ukim.finki.wp.kino.config.JwtProperties;
import mk.ukim.finki.wp.kino.user.entity.RefreshToken;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.RefreshTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class RefreshTokenServiceTest {

    private static final Duration TTL = Duration.ofDays(30);

    private final Map<String, RefreshToken> store = new HashMap<>();
    private final RefreshTokenRepository repository = mock(RefreshTokenRepository.class);
    private final RefreshTokenService service = new RefreshTokenService(repository, new JwtProperties(
            "unit-test-secret-that-is-at-least-32-characters", Duration.ofMinutes(15), TTL));

    private User user;

    @BeforeEach
    void setUp() {
        user = new User("riste@example.com", "$2a$10$hash", "Riste");
        user.setId(1L);

        when(repository.save(any(RefreshToken.class))).thenAnswer(invocation -> {
            RefreshToken token = invocation.getArgument(0);
            store.put(token.getTokenHash(), token);
            return token;
        });
        when(repository.findByTokenHash(any())).thenAnswer(invocation ->
                Optional.ofNullable(store.get(invocation.<String>getArgument(0))));
        when(repository.revokeFamily(any(UUID.class), any(Instant.class))).thenAnswer(invocation -> {
            UUID familyId = invocation.getArgument(0);
            Instant now = invocation.getArgument(1);
            store.values().stream()
                    .filter(t -> t.getFamilyId().equals(familyId) && !t.isRevoked())
                    .forEach(t -> t.setRevokedAt(now));
            return 1;
        });
    }

    @Test
    void startSession_storesOnlyTheHash() {
        var issued = service.startSession(user, Instant.now()).refreshToken();

        assertThat(issued.token()).hasSizeGreaterThan(30);
        assertThat(store).doesNotContainKey(issued.token());
        assertThat(store).hasSize(1);
        RefreshToken stored = store.values().iterator().next();
        assertThat(stored.getTokenHash()).hasSize(64);
        assertThat(stored.getFamilyId()).isNotNull();
        assertThat(stored.getRevokedAt()).isNull();
        assertThat(stored.getExpiresAt()).isAfter(Instant.now());
    }

    @Test
    void tokens_areUniquePerCall() {
        var first = service.startSession(user, Instant.now()).refreshToken();
        var second = service.startSession(user, Instant.now()).refreshToken();

        assertThat(first.token()).isNotEqualTo(second.token());
        assertThat(first.token()).isNotEqualTo(second.token());
    }

    @Test
    void rotate_revokesOldTokenAndKeepsFamily() {
        Instant now = Instant.now();
        var first = service.startSession(user, now).refreshToken();
        String family = byToken(first.token()).getFamilyId().toString();

        var rotation = service.rotate(first.token(), now);

        assertThat(rotation.valid()).isTrue();
        assertThat(rotation.user().getId()).isEqualTo(1L);
        assertThat(rotation.refreshToken().token()).isNotEqualTo(first.token());
        assertThat(byToken(first.token()).isRevoked()).isTrue();
        assertThat(byToken(rotation.refreshToken().token()).getFamilyId().toString()).isEqualTo(family);
    }

    @Test
    void rotate_withRevokedToken_revokesWholeFamily() {
        Instant now = Instant.now();
        var first = service.startSession(user, now).refreshToken();
        var second = service.rotate(first.token(), now).refreshToken();

        assertThat(service.rotate(first.token(), now).valid()).isFalse();

        assertThat(byToken(second.token()).isRevoked()).isTrue();
    }

    @Test
    void rotate_withExpiredToken_isRejected() {
        Instant issuedAt = Instant.now().minus(TTL).minus(Duration.ofDays(1));
        var issued = service.startSession(user, issuedAt).refreshToken();

        assertThat(service.rotate(issued.token(), Instant.now()).valid()).isFalse();
    }

    @Test
    void rotate_withUnknownToken_isRejected() {
        assertThat(service.rotate("unknown", Instant.now()).valid()).isFalse();
    }

    @Test
    void revokeFamilyFor_isIdempotent() {
        var issued = service.startSession(user, Instant.now()).refreshToken();

        service.revokeFamilyFor(issued.token(), Instant.now());
        service.revokeFamilyFor(issued.token(), Instant.now());
        service.revokeFamilyFor("unknown-token", Instant.now());

        assertThat(byToken(issued.token()).isRevoked()).isTrue();
    }

    private RefreshToken byToken(String rawToken) {
        return store.get(RefreshTokenServiceTestAccess.hash(rawToken));
    }

    static final class RefreshTokenServiceTestAccess {
        static String hash(String raw) {
            try {
                var method = RefreshTokenService.class.getDeclaredMethod("hash", String.class);
                method.setAccessible(true);
                return (String) method.invoke(null, raw);
            } catch (ReflectiveOperationException e) {
                throw new IllegalStateException(e);
            }
        }
    }
}
