package mk.ukim.finki.wp.kino.user.entity;

import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.io.Serializable;

/** Composite key for a user's four profile pin slots. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode
public class ProfilePinnedFavoriteId implements Serializable {
    private Long user;
    private Integer slotPosition;
}
