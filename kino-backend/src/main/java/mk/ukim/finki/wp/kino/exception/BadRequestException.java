package mk.ukim.finki.wp.kino.exception;

/** A request which is syntactically valid but violates a cross-field business rule. */
public class BadRequestException extends RuntimeException {
    public BadRequestException(String message) {
        super(message);
    }
}
