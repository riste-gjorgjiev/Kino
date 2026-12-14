package mk.ukim.finki.wp.kino.auth.service;

import mk.ukim.finki.wp.kino.auth.security.InvalidRefreshTokenException;
import mk.ukim.finki.wp.kino.config.JwtProperties;
import mk.ukim.finki.wp.kino.user.entity.RefreshToken;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.RefreshTokenRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Issues, rotates and revokes opaque refresh tokens.
 *
 * <p>Design: 256-bit random tokens, stored only as SHA-256 hashes, grouped into a
 * family per login. Rotation revokes the presented token and issues a successor
 * into the same family. Presenting an already-revoked token is treated as theft
 * and revokes the whole family.</p>
 *
 * <p>Every public method opens its own transaction ({@code REQUIRES_NEW}) so a
 * replay revokes the family even though the caller reports a 401 by throwing:
 * the original transaction is only marked rollback-only when it is the one that
 * fails, which this service side-steps. Callers run outside a transaction.</p>
 */
@Service
public class RefreshTokenService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int TOKEN_BYTES = 32;

    private final RefreshTokenRepository repository;
    private final JwtProperties properties;

    public RefreshTokenService(RefreshTokenRepository repository, JwtProperties properties) {
        this.repository = repository;
        this.properties = properties;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Result startSession(User user, Instant now) {
        return new Result(user, issue(user, UUID.randomUUID(), now), true);
    }

    /**
     * Rotates without throwing, so a replay's family revocation is committed.
     * The caller decides how to report failure (HTTP 401).
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Result rotate(String presentedToken, Instant now) {
        RefreshToken current = repository.findByTokenHash(hash(presentedToken)).orElse(null);
        if (current == null) {
            return Result.invalid();
        }
        if (current.isRevoked()) {
            // Reuse of a rotated token: assume theft and kill the whole family.
            repository.revokeFamily(current.getFamilyId(), now);
            return Result.invalid();
        }
        if (current.isExpired(now)) {
            return Result.invalid();
        }

        current.setRevokedAt(now);
        User owner = current.getUser();
        // Touch the owner eagerly: the caller uses it after this transaction ends.
        owner.getEmail();
        Issued issued = issue(owner, current.getFamilyId(), now);
        return new Result(owner, issued, true);
    }

    /**
     * Revokes the family that {@code rawToken} belongs to. Unknown tokens are a
     * no-op so logout is idempotent.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void revokeFamilyFor(String rawToken, Instant now) {
        repository.findByTokenHash(hash(rawToken))
                .ifPresent(token -> repository.revokeFamily(token.getFamilyId(), now));
    }

    @Transactional
    public int deleteExpired(Instant cutoff) {
        return repository.deleteExpiredBefore(cutoff);
    }

    private Issued issue(User user, UUID familyId, Instant now) {
        String raw = newRawToken();
        RefreshToken token = repository.save(new RefreshToken(
                user,
                hash(raw),
                familyId,
                now.plus(properties.refreshTokenTtl())
        ));
        return new Issued(raw, token.getExpiresAt());
    }

    private static String newRawToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    public record Issued(String token, Instant expiresAt) {}

    /**
     * @param valid false when the presented token was unknown, expired or replayed
     */
    public record Result(User user, Issued refreshToken, boolean valid) {

        public static Result invalid() {
            return new Result(null, null, false);
        }

        public Result orThrow() {
            if (!valid) {
                throw new InvalidRefreshTokenException();
            }
            return this;
        }
    }
}
