package com.aistudyhub.service;

import java.util.*;
import java.util.regex.Pattern;

/** Derive identifiers from the current catalog. Ambiguous initials never narrow retrieval. */
final class SubjectCatalog {
    record Course(int id, String code, String name) {}
    private static final Pattern PREFIX = Pattern.compile("^([a-z]{3,})(?=\\d)");
    private static final Pattern ACRONYM = Pattern.compile("\\b[A-Z]{3,}\\b");

    static List<Course> match(String message, List<Course> courses) {
        var tokens = LexicalSearch.words(message);
        var keys = new HashSet<>(tokens);
        String phrase = " " + LexicalSearch.fold(String.join(" ", tokens)) + " ";
        var exact = new ArrayList<Course>();
        var named = new ArrayList<Course>();
        var prefixes = new ArrayList<Course>();
        var initials = new ArrayList<Course>();
        for (Course course : courses) {
            String code = Objects.toString(course.code(), "").strip().toLowerCase(Locale.ROOT);
            if (!code.isBlank() && keys.contains(code)) exact.add(course);
            var prefix = PREFIX.matcher(code);
            if (prefix.find() && keys.contains(prefix.group())) prefixes.add(course);

            String name = Objects.toString(course.name(), "");
            var words = LexicalSearch.words(name);
            if (words.size() > 1 && phrase.contains(" " + LexicalSearch.fold(String.join(" ", words)) + " "))
                named.add(course);
            StringBuilder abbreviation = new StringBuilder();
            for (String word : words) abbreviation.appendCodePoint(word.codePointAt(0));
            if ((words.size() >= 3 && keys.contains(abbreviation.toString()))
                    || ACRONYM.matcher(name).results().anyMatch(m -> keys.contains(m.group().toLowerCase(Locale.ROOT))))
                initials.add(course);
        }
        if (!exact.isEmpty()) return exact;
        if (!named.isEmpty()) return named;
        if (!prefixes.isEmpty()) return prefixes;
        return initials.size() == 1 ? initials : List.of();
    }
}
