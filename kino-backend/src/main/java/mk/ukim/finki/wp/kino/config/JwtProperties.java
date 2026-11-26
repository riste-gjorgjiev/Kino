package mk.ukim.finki.wp.kino.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

/**
 * JWT configuration. Validated at startup so the application refuses to boot
 * with a missing or too-short signing secret.
 */
@Validated
@ConfigurationProperties(prefix = "kino.jwt")
public record JwtProperties(
        @NotBlank
        @Size(min = 32, message = "must be at least 32 characters")
        String secret,

        @NotNull
        Duration accessTokenTtl,

        @NotNull
        Duration refreshTokenTtl
) {}
