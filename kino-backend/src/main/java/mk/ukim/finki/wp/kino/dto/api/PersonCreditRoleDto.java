package mk.ukim.finki.wp.kino.dto.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@JsonInclude(JsonInclude.Include.ALWAYS)
public class PersonCreditRoleDto {
    public static final String CAST = "CAST";
    public static final String CREW = "CREW";

    private String creditId;
    private String type;
    private String character;
    private String department;
    private String job;

    public PersonCreditRoleDto(String creditId, String type, String character,
                               String department, String job) {
        this.creditId = creditId;
        this.type = type;
        this.character = character;
        this.department = department;
        this.job = job;
    }
}
