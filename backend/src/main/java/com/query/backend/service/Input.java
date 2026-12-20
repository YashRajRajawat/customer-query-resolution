package com.query.backend.service;

final class Input {
    static boolean text(String value, int limit) {
        return value != null && !value.isBlank() && value.length() <= limit;
    }

    static boolean email(String value) {
        return text(value, 254) && value.matches("[a-zA-Z0-9_+.%'-]+@[a-zA-Z0-9-]+(\\.[a-zA-Z0-9-]+)+");
    }
}
