package mk.ukim.finki.wp.kino.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Class-level rules which cannot be expressed by a single request parameter. */
@Documented
@Constraint(validatedBy = BrowseRequestValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidBrowseRequest {
    String message() default "Invalid browse filters";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
