package mk.ukim.finki.wp.kino.user.security;

import mk.ukim.finki.wp.kino.user.entity.User;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

/**
 * {@link UserDetails} view of a Kino account. Carries the account id so
 * controllers can resolve the current user without a second query.
 */
public class KinoUserPrincipal implements UserDetails {

    private final Long id;
    private final String email;
    private final String passwordHash;
    private final String displayName;
    private final String role;

    public KinoUserPrincipal(User user) {
        this.id = user.getId();
        this.email = user.getEmail();
        this.passwordHash = user.getPasswordHash();
        this.displayName = user.getDisplayName();
        this.role = user.getRole().name();
    }

    /**
     * Principal rebuilt from JWT claims (no password; already signature-verified).
     */
    public KinoUserPrincipal(Long id, String email, String role) {
        this.id = id;
        this.email = email;
        this.passwordHash = null;
        this.displayName = null;
        this.role = role;
    }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getDisplayName() {
        return displayName;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role));
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return email;
    }
}
