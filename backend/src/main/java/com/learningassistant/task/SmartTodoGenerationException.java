package com.learningassistant.task;

import org.springframework.http.HttpStatus;

public class SmartTodoGenerationException extends RuntimeException {
    private final HttpStatus status;

    public SmartTodoGenerationException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public SmartTodoGenerationException(HttpStatus status, String message, Throwable cause) {
        super(message, cause);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }
}
