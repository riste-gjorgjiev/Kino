package mk.ukim.finki.wp.kino.exception;

/** Maps to HTTP 409 with the message as the error body. */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
