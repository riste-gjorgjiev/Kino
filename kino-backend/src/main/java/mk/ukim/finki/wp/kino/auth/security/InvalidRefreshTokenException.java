package mk.ukim.finki.wp.kino.auth.security;

import org.springframework.security.authentication.BadCredentialsException;

/**
 * A missing, expired, revoked or replayed refresh token. Extends
 * {@link BadCredentialsException} so it maps to the same generic 401 response.
 */
public class InvalidRefreshTokenException extends BadCredentialsException {

    public InvalidRefreshTokenException() {
        super("Invalid refresh token");
    }
}
