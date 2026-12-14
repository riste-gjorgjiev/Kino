package mk.ukim.finki.wp.kino.auth.dto;

/**
 * @param accessToken       bearer token for the {@code Authorization} header
 * @param refreshToken      opaque, rotating; stored by the client and used once
 * @param expiresInSeconds  access-token lifetime
 * @param refreshExpiresInSeconds refresh-token lifetime
 */
public record AuthResponse(
        String accessToken,
        String refreshToken,
        long expiresInSeconds,
        long refreshExpiresInSeconds,
        UserDto user
) {}
