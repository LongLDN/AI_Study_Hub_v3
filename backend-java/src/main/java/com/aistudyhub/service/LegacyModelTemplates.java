package com.aistudyhub.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.Locale;

import static com.aistudyhub.service.AiRoutingConfig.JSON;
import static com.aistudyhub.service.AiRoutingConfig.check;

/** Read compatibility for legacy version 1/2 documents. Converts auth enum into request.headers in memory. */
final class LegacyModelTemplates {
    private LegacyModelTemplates() {}

    static ObjectNode normalize(String format, String authType, String secretRef, JsonNode source, String loc) {
        ObjectNode model = source.deepCopy();
        if (!model.has("request") && !model.has("response")) {
            check(!format.equals("custom-json"), loc + "request and response templates are required");
            ObjectNode request = model.putObject("request").put("method", "POST");
            ObjectNode body = request.putObject("body");
            ObjectNode response = model.putObject("response");
            boolean system = !model.path("systemPrompt").asText().isEmpty();
            if (format.equals("gemini-content")) {
                request.put("path", "/models/{{model}}:generateContent");
                body.putArray("contents").addObject().putArray("parts").addObject().put("text", "{{prompt}}");
                if (system) body.putObject("systemInstruction").putArray("parts").addObject().put("text", "{{system}}");
                var params = JSON.createObjectNode();
                copy(model, params, "temperature", "temperature");
                copy(model, params, "topP", "topP");
                copy(model, params, "maxTokens", "maxOutputTokens");
                if (!params.isEmpty()) body.set("generationConfig", params);
                response.put("text", "candidates[0].content.parts[*].text").put("model", "modelVersion")
                        .put("promptTokens", "usageMetadata.promptTokenCount")
                        .put("completionTokens", "usageMetadata.candidatesTokenCount")
                        .put("totalTokens", "usageMetadata.totalTokenCount");
            } else {
                request.put("path", "/chat/completions");
                body.put("model", "{{model}}");
                var messages = body.putArray("messages");
                if (system) messages.addObject().put("role", "system").put("content", "{{system}}");
                messages.addObject().put("role", "user").put("content", "{{prompt}}");
                copy(model, body, "temperature", "temperature");
                copy(model, body, "topP", "top_p");
                copy(model, body, "maxTokens", model.path("tokenField").asText("max_tokens"));
                response.put("text", "choices[0].message.content").put("model", "model")
                        .put("promptTokens", "usage.prompt_tokens").put("completionTokens", "usage.completion_tokens")
                        .put("totalTokens", "usage.total_tokens");
            }
        }
        // Inject legacy auth enum into request.headers so runtime uses only request.headers.
        if (authType != null && !authType.equals("none") && secretRef != null && !secretRef.isEmpty()
                && model.path("request").isObject()) {
            ObjectNode request = (ObjectNode) model.get("request");
            ObjectNode headers = request.has("headers") && request.get("headers").isObject()
                    ? (ObjectNode) request.get("headers") : request.putObject("headers");
            if (!hasSecretHeader(headers)) {
                String token = "{secret:" + secretRef + "}";
                switch (authType) {
                    case "bearer" -> headers.put("Authorization", "Bearer " + token);
                    case "x-api-key" -> headers.put("x-api-key", token);
                    case "x-goog-api-key" -> headers.put("x-goog-api-key", token);
                    default -> { /* validated elsewhere */ }
                }
            }
        }
        // With an explicit request the old runtime already used only request.body.
        model.remove(List.of("temperature", "topP", "maxTokens", "tokenField", "auth"));
        ModelMapping.validate(model, loc);
        return model;
    }

    private static boolean hasSecretHeader(ObjectNode headers) {
        for (var entry : headers.properties()) {
            String lower = entry.getKey().toLowerCase(Locale.ROOT);
            if (lower.equals("authorization") || lower.equals("x-api-key") || lower.equals("x-goog-api-key")
                    || lower.equals("api-key")
                    || (entry.getValue().isTextual()
                    && ModelMapping.SECRET_PLACEHOLDER.matcher(entry.getValue().asText()).find())) {
                return true;
            }
        }
        return false;
    }

    private static void copy(JsonNode from, ObjectNode to, String field, String name) {
        if (from.has(field)) to.set(name, from.get(field));
    }
}
