package mk.ukim.finki.wp.kino.auth;

import mk.ukim.finki.wp.kino.auth.dto.AuthResponse;
import mk.ukim.finki.wp.kino.auth.dto.LoginRequest;
import mk.ukim.finki.wp.kino.auth.dto.RefreshRequest;
import mk.ukim.finki.wp.kino.auth.dto.RegisterRequest;
import mk.ukim.finki.wp.kino.auth.security.InvalidRefreshTokenException;
import mk.ukim.finki.wp.kino.auth.service.AuthService;
import mk.ukim.finki.wp.kino.auth.service.JwtService;
import mk.ukim.finki.wp.kino.auth.service.RefreshTokenService;
import mk.ukim.finki.wp.kino.config.JwtProperties;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthServiceTest {

    private static final JwtProperties PROPERTIES = new JwtProperties(
            "unit-test-secret-that-is-at-least-32-characters", Duration.ofMinutes(15), Duration.ofDays(30));

    private final UserRepository userRepository = mock(UserRepository.class);
    private final RefreshTokenService refreshTokenService = mock(RefreshTokenService.class);
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
    private final JwtService jwtService = new JwtService(PROPERTIES);
    private final JwtProperties properties = PROPERTIES;
    // Real clock: issued/expiry claims must be valid as of "now" for the parser.
    private final Instant now = Instant.now();

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(userRepository, passwordEncoder, jwtService, refreshTokenService,
                properties, Clock.fixed(now, java.time.ZoneOffset.UTC));
        when(refreshTokenService.startSession(any(User.class), any(Instant.class)))
                .thenReturn(new RefreshTokenService.Result(existingUser(), new RefreshTokenService.Issued("refresh-token", now.plus(Duration.ofDays(30))), true));
    }

    @Test
    void register_normalisesEmailHashesPasswordAndStartsSession() {
        when(userRepository.existsByEmailIgnoreCase("riste@example.com")).thenReturn(false);
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
            User saved = invocation.getArgument(0);
            saved.setId(42L);
            return saved;
        });

        AuthResponse response = authService.register(new RegisterRequest("  Riste@Example.COM ", "password123", "  Riste "));

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(captor.capture());
        User saved = captor.getValue();
        assertThat(saved.getEmail()).isEqualTo("riste@example.com");
        assertThat(saved.getDisplayName()).isEqualTo("Riste");
        assertThat(saved.getPasswordHash()).isNotEqualTo("password123");
        assertThat(passwordEncoder.matches("password123", saved.getPasswordHash())).isTrue();

        assertThat(response.accessToken()).isNotBlank();
        assertThat(response.refreshToken()).isEqualTo("refresh-token");
        assertThat(response.expiresInSeconds()).isEqualTo(900);
        assertThat(response.refreshExpiresInSeconds()).isEqualTo(2_592_000);
        assertThat(response.user().id()).isEqualTo(42L);
        assertThat(response.user().email()).isEqualTo("riste@example.com");
        assertThat(jwtService.parse(response.accessToken())).isPresent();
    }

    @Test
    void register_withExistingEmail_throwsConflict() {
        when(userRepository.existsByEmailIgnoreCase("riste@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(new RegisterRequest("riste@example.com", "password123", "Riste")))
                .isInstanceOf(ConflictException.class);

        verify(userRepository, never()).saveAndFlush(any());
    }

    @Test
    void login_withCorrectPassword_returnsTokens() {
        User user = existingUser();
        when(userRepository.findByEmailIgnoreCase("riste@example.com")).thenReturn(Optional.of(user));

        AuthResponse response = authService.login(new LoginRequest("riste@example.com", "password123"));

        assertThat(response.accessToken()).isNotBlank();
        assertThat(response.user().id()).isEqualTo(1L);
    }

    @Test
    void login_withWrongPassword_throwsBadCredentials() {
        when(userRepository.findByEmailIgnoreCase("riste@example.com")).thenReturn(Optional.of(existingUser()));

        assertThatThrownBy(() -> authService.login(new LoginRequest("riste@example.com", "wrong-password")))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Invalid email or password");
    }

    @Test
    void login_withUnknownEmail_throwsSameGenericError() {
        when(userRepository.findByEmailIgnoreCase("nobody@example.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login(new LoginRequest("nobody@example.com", "password123")))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Invalid email or password");
    }

    @Test
    void refresh_returnsRotatedPairForOwner() {
        User user = existingUser();
        when(refreshTokenService.rotate("old-refresh", now)).thenReturn(new RefreshTokenService.Result(
                user, new RefreshTokenService.Issued("new-refresh", now.plus(Duration.ofDays(30))), true));

        AuthResponse response = authService.refresh(new RefreshRequest("old-refresh"));

        assertThat(response.refreshToken()).isEqualTo("new-refresh");
        assertThat(response.user().id()).isEqualTo(1L);
    }

    @Test
    void refresh_withInvalidToken_propagatesFailure() {
        when(refreshTokenService.rotate(any(), any())).thenReturn(RefreshTokenService.Result.invalid());

        assertThatThrownBy(() -> authService.refresh(new RefreshRequest("bad")))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void logout_revokesFamily() {
        authService.logout("refresh-token");

        verify(refreshTokenService).revokeFamilyFor("refresh-token", now);
    }

    @Test
    void currentUser_throwsNotFoundWhenMissing() {
        when(userRepository.findById(9L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.currentUser(9L))
                .isInstanceOf(mk.ukim.finki.wp.kino.exception.NotFoundException.class);
    }

    private User existingUser() {
        User user = new User("riste@example.com", passwordEncoder.encode("password123"), "Riste");
        user.setId(1L);
        return user;
    }
}
