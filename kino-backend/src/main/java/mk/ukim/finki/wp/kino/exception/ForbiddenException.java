package mk.ukim.finki.wp.kino.exception;

/** The caller may see the resource but is not allowed to change it (403). */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) {
        super(message);
    }
}
