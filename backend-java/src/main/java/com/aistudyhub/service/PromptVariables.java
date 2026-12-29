package com.aistudyhub.service;

import com.aistudyhub.exception.BadRequestException;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/** Match the single-pass renderer in backend-python/src/prompts/prompt_templates.py. */
public final class PromptVariables {
    private static final Pattern TOKEN = Pattern.compile("\\{([a-zA-Z_][a-zA-Z_0-9]*)}");
    private static final Map<String, List<String>> REQUIRED = Map.of(
            "prompt.ai_tutor", List.of("question", "subject_name", "context"),
            "prompt.summary", List.of("document_text"),
            "prompt.quiz_generation", List.of("document_text", "subject_name", "num_questions", "question_type", "difficulty"),
            "prompt.moderation", List.of("title", "summary_text", "subject_name", "subject_code", "subject_description"),
            "prompt.translate", List.of("message"),
            "prompt.connection_test", List.of(),
            "prompt.grading", List.of("question", "subject_name", "correct_answer", "student_answer"));

    private PromptVariables() {}

    private static List<String> variables(String text) {
        return TOKEN.matcher(text == null ? "" : text).results().map(match -> match.group(1)).toList();
    }

    public static void validate(String key, String original, String draft) {
        var required = REQUIRED.get(key);
        if (required == null || draft == null || draft.isBlank()) throw new BadRequestException("Invalid prompt: " + key);
        var before = variables(original);
        var after = variables(draft);
        for (String field : required) {
            if (!after.contains(field)) throw new BadRequestException("Missing {" + field + "} in " + key);
        }
        // Allow repair of older templates with missing variables. Keep existing occurrences in order.
        var retained = after.stream().filter(before::contains).toList();
        if (!retained.equals(before)) throw new BadRequestException("Keep existing variables in their original order.");
        for (String field : after) {
            boolean optional = ("prompt.quiz_generation".equals(key) && field.equals("title"))
                    || (("prompt.summary".equals(key) || "prompt.quiz_generation".equals(key)) && field.equals("text"));
            if ((!required.contains(field) && !optional)
                    || (!before.contains(field) && java.util.Collections.frequency(after, field) > 1))
                throw new BadRequestException("Unexpected variable {" + field + "} in " + key);
        }
    }
}
