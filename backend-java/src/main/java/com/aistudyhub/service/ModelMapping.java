package com.aistudyhub.service;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import static com.aistudyhub.service.AiRoutingConfig.check;

/** Templates are JSON values, never executable expressions or raw secrets. */
final class ModelMapping {
    static final Pattern SECRET_PLACEHOLDER = Pattern.compile("\\{secret:([^{}]+)}");
    static final Pattern SECRET_NAME = Pattern.compile("[a-z][a-z0-9_-]{0,62}(?:/[a-z][a-z0-9_-]{0,62})?");
    private static final Pattern ENV_PLACEHOLDER = Pattern.compile("\\{env:[^{}]+}");
    private static final Pattern PATH = Pattern.compile("(?:\\$\\.)?[\\w-]+(?:\\.[\\w-]+|\\[(?:[0-9]{1,6}|\\*)])*");
    private static final Pattern VARIABLE = Pattern.compile("\\{\\{([^{}]+)}}");
    private static final Set<String> BLOCKED_HEADERS = Set.of(
            "host", "content-length", "transfer-encoding", "connection", "keep-alive",
            "proxy-authenticate", "proxy-authorization", "te", "trailers", "upgrade",
            "cookie", "set-cookie", "content-encoding", "content-type", "trailer", "expect",
            "forwarded", "x-real-ip", "x-http-method-override", "x-original-url", "x-rewrite-url");
    private static final Pattern SENSITIVE_HEADER = Pattern.compile(
            "api-?key|auth|token|secret|password|(?:^|-)key$");
    private static final Set<String> OUTPUT = Set.of(
            "text", "model", "promptTokens", "completionTokens", "totalTokens");

    record HeaderSecret(String secretRef, String headerName, String template) {
        static final HeaderSecret NONE = new HeaderSecret("", "", "");
        boolean present() { return !secretRef.isEmpty(); }
    }

    static HeaderSecret validate(JsonNode model, String loc) {
        JsonNode request = model.path("request");
        check(request.isObject() && "POST".equals(request.path("method").asText("POST")),
                loc + "request.method must be POST");
        request.fieldNames().forEachRemaining(k -> check(Set.of("method", "path", "headers", "body").contains(k),
                loc + "request has an unsupported field"));
        String path = request.path("path").asText("").replace("{{model}}", "model");
        check(path.matches("/[A-Za-z0-9_./:~-]*") && !path.contains("//") && !path.contains("..") && !path.contains("/./"),
                loc + "request.path must be relative to the API root");
        HeaderSecret secret = validateHeaders(request, loc);
        var body = request.path("body");
        check(body.isObject() && hasPrompt(body, 0, loc), loc + "request.body must include {{prompt}}");
        var response = model.path("response");
        check(response.isObject() && response.has("text"), loc + "response.text is required");
        response.properties().forEach(e -> check(OUTPUT.contains(e.getKey()) && e.getValue().isTextual()
                && e.getValue().asText().length() <= 300 && PATH.matcher(e.getValue().asText()).matches(),
                loc + "invalid response field or JSON path"));
        return secret;
    }

    private static HeaderSecret validateHeaders(JsonNode request, String loc) {
        if (!request.has("headers")) return HeaderSecret.NONE;
        var headers = request.get("headers");
        check(headers.isObject(), loc + "request.headers must be an object");
        Set<String> seen = new HashSet<>();
        HeaderSecret found = HeaderSecret.NONE;
        for (var entry : headers.properties()) {
            String rawName = entry.getKey();
            String lower = rawName.toLowerCase(Locale.ROOT);
            String canonical = lower.replace('_', '-');
            check(rawName.matches("[A-Za-z0-9._-]+") && seen.add(canonical),
                    loc + "invalid or duplicate request header: " + rawName);
            check(!BLOCKED_HEADERS.contains(canonical) && !canonical.startsWith("proxy-")
                            && !canonical.startsWith("x-forwarded-"),
                    loc + "blocked request header: " + rawName);
            check(entry.getValue().isTextual() && entry.getValue().asText().matches("[!-~](?:[ -~]{0,510}[!-~])?"),
                    loc + "invalid value for request header: " + rawName);
            String value = entry.getValue().asText();
            check(!ENV_PLACEHOLDER.matcher(value).find(),
                    loc + "use {secret:<name>} in request.headers and enter the key in the API key field");

            // Any provider header can carry the model's one scoped credential.
            check(!SECRET_PLACEHOLDER.matcher(value).replaceAll("").contains("{secret:"),
                    loc + "invalid secret placeholder");
            var matcher = SECRET_PLACEHOLDER.matcher(value);
            boolean hasSecret = false;
            while (matcher.find()) {
                String ref = matcher.group(1);
                check(SECRET_NAME.matcher(ref).matches(),
                        loc + "invalid secret name in {secret:" + ref + "}");
                check(!found.present(), loc + "use at most one {secret:<name>} placeholder per model");
                found = new HeaderSecret(ref, lower, value);
                hasSecret = true;
            }
            if (SENSITIVE_HEADER.matcher(canonical).find()) {
                check(hasSecret, loc + "use {secret:<name>} in " + rawName
                        + " and enter the real key in the API key field");
            }
        }
        return found;
    }

    private static boolean hasPrompt(JsonNode value, int depth, String loc) {
        check(depth <= 30, loc + "request.body exceeds 30 levels");
        boolean found = false;
        if (value.isTextual()) {
            String text = value.asText();
            check(!SECRET_PLACEHOLDER.matcher(text).find(),
                    loc + "put {secret:<name>} in request.headers, not request.body");
            var matcher = VARIABLE.matcher(text);
            while (matcher.find()) {
                check(Set.of("prompt", "model", "system").contains(matcher.group(1)), loc + "unknown placeholder");
                found |= matcher.group(1).equals("prompt");
            }
        } else {
            if (value.isObject()) value.fieldNames().forEachRemaining(k ->
                    check(!k.matches("(?i)(api[_-]?key|authorization|password|access[_-]?token|secret|x-api-key)"),
                            loc + "put credentials in request.headers via {secret:<name>}"));
            for (var item : value) found |= hasPrompt(item, depth + 1, loc);
        }
        return found;
    }
}
