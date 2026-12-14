package mk.ukim.finki.wp.kino.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Registration payload. Deliberately has no role field: every new account is a
 * plain {@code USER}.
 * */
public record RegisterRequest(
        @NotBlank(message = "must not be blank")
        @Email(message = "must be a valid email")
        @Size(max = 320, message = "must be at most 320 characters")
        String email,

        @NotBlank(message = "must not be blank")
        @Size(min = 8, max = 72, message = "must be between 8 and 72 characters")
        String password,

        @NotBlank(message = "must not be blank")
        @Size(min = 2, max = 50, message = "must be between 2 and 50 characters")
        String displayName
) {
}
