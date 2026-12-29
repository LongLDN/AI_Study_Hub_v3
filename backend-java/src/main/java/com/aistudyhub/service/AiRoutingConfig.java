package com.aistudyhub.service;

import com.aistudyhub.exception.BadRequestException;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.net.URI;
import java.util.*;
import java.util.regex.Pattern;

/** Parses the single JSON config document. Credentials live outside JSON and bind via request.headers {secret:...}. */
public final class AiRoutingConfig {
    static final ObjectMapper JSON = new ObjectMapper()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    private static final Pattern ID = Pattern.compile("[a-z][a-z0-9_-]{0,62}");
    private static final Set<String> TASKS = Set.of("chat", "translate", "summary", "moderation", "quiz");
    private final Map<String, Target> models = new LinkedHashMap<>();
    private final Map<String, List<String>> routes = new HashMap<>();
    private final JsonNode root;

    public record Choice(String id, String name, String provider, String icon, String modelID) {}

    record Target(String ref, String provider, String protocol, String url,
                  String secretRef, String headerName, String headerTemplate,
                  JsonNode options, Choice choice) {
        String normalizedUrl() {
            return url.replaceFirst("/+$", "");
        }

        boolean sameCredentialScope(Target other) {
            return other != null
                    && !secretRef.isEmpty()
                    && secretRef.equals(other.secretRef)
                    && normalizedUrl().equals(other.normalizedUrl())
                    && headerName.equalsIgnoreCase(other.headerName)
                    && headerTemplate.equals(other.headerTemplate);
        }

        ObjectNode document() {
            ObjectNode doc = JSON.createObjectNode()
                    .put("provider", choice.provider())
                    .put("protocol", protocol)
                    .put("baseURL", url);
            doc.setAll((ObjectNode) options);
            return doc;
        }

        ObjectNode runtime(String key) {
            ObjectNode target = options.deepCopy();
            target.remove(List.of("name", "selectable", "icon"));
            return target.put("provider", provider)
                    .put("protocol", protocol)
                    .put("baseURL", url)
                    .put("key", key);
        }
    }

    static AiRoutingConfig parse(String source) {
        check(source != null && source.length() <= 131072, "Expected a JSON document up to 128 KiB");
        try {
            return new AiRoutingConfig(JSON.readTree(source));
        } catch (com.fasterxml.jackson.core.JsonProcessingException ex) {
            var at = ex.getLocation();
            throw new BadRequestException("Invalid or duplicate JSON field" + (at == null ? "" :
                    " at line " + at.getLineNr() + ", column " + at.getColumnNr()));
        }
    }

    private AiRoutingConfig(JsonNode doc) {
        this.root = doc;
        int version = doc != null && doc.path("version").isIntegralNumber() ? doc.path("version").asInt() : -1;
        if (version == 3) {
            fields(doc, "/", "version", "models", "model", "fallback", "tasks");
            var entries = doc.path("models");
            check(entries.isObject() && !entries.isEmpty(), "/models is required");
            entries.properties().forEach(entry -> addSingle(entry.getKey(), entry.getValue(), false));
        } else if (version == 2) {
            fields(doc, "/", "version", "models", "model", "fallback", "tasks");
            var entries = doc.path("models");
            check(entries.isObject() && !entries.isEmpty(), "/models is required");
            entries.properties().forEach(entry -> addSingle(entry.getKey(), entry.getValue(), true));
        } else {
            fields(doc, "/", "$schema", "version", "providers", "model", "fallback", "tasks");
            check(!doc.has("$schema") || "./ai-providers.schema.json".equals(doc.path("$schema").textValue()), "/$schema");
            check(version == 1, "/version must be 1, 2 or 3");
            JsonNode providers = doc.path("providers");
            check(providers.isObject() && !providers.isEmpty(), "/providers is required");
            Set<String> secrets = new HashSet<>();
            providers.properties().forEach(entry -> addProvider(entry.getKey(), entry.getValue(), secrets));
        }
        check(models.size() <= 100, "At most 100 models per configuration");
        validateSecretScopes();
        routes.put("default", route(doc, "/"));
        if (doc.has("tasks")) {
            JsonNode tasks = doc.get("tasks");
            check(tasks.isObject(), "/tasks");
            tasks.properties().forEach(e -> {
                String path = "/tasks/" + e.getKey() + "/";
                check(TASKS.contains(e.getKey()), path);
                fields(e.getValue(), path, "model", "fallback");
                routes.put(e.getKey(), route(e.getValue(), path));
            });
        }
    }

    private void addSingle(String ref, JsonNode source, boolean allowLegacyAuth) {
        String[] parts = ref.split("/", -1);
        check(parts.length == 2 && ID.matcher(parts[0]).matches() && ID.matcher(parts[1]).matches(),
                "Invalid model reference.");
        check(source.isObject(), "Expected one model JSON object.");
        ObjectNode options = source.deepCopy();
        var label = text(options, "provider", 100, ref + "/");
        var protocol = text(options, "protocol", 40, ref + "/");
        var url = text(options, "baseURL", 512, ref + "/");
        String legacyAuth = null;
        if (allowLegacyAuth) {
            legacyAuth = text(options, "auth", 32, ref + "/");
            validateConnection(protocol, url, legacyAuth, ref + "/");
        } else {
            check(!options.has("auth"), ref + "/remove auth and use request.headers with {secret:<name>}");
            validateUrl(url, ref + "/");
            check("custom-json".equals(protocol), ref + "/unsupported protocol");
        }
        options.remove(List.of("provider", "protocol", "baseURL", "auth"));
        String legacySecret = legacyAuth != null && !legacyAuth.equals("none") ? ref : "";
        addModel(parts[0], parts[1], label, protocol, url, legacyAuth, legacySecret, options, ref + "/");
    }

    private static void validateConnection(String protocol, String url, String type, String path) {
        validateUrl(url, path);
        boolean valid = switch (protocol) {
            case "custom-json" -> Set.of("bearer", "x-api-key", "x-goog-api-key", "none").contains(type);
            case "openai-chat" -> Set.of("bearer", "x-api-key", "none").contains(type);
            case "gemini-content" -> type.equals("x-goog-api-key");
            default -> false;
        };
        check(valid, path + "unsupported protocol or authentication type");
    }

    private void addProvider(String id, JsonNode p, Set<String> secrets) {
        check(ID.matcher(id).matches(), "/providers has an invalid identifier");
        String path = "/providers/" + id + "/";
        fields(p, path, "name", "protocol", "settings", "models");
        String protocol = p.path("protocol").asText();
        JsonNode settings = p.path("settings");
        fields(settings, path + "settings/", "baseURL", "auth");
        String url = text(settings, "baseURL", 512, path + "settings/");
        JsonNode auth = settings.path("auth");
        fields(auth, path + "settings/auth/", "type", "secretRef");
        String type = auth.path("type").asText();
        validateConnection(protocol, url, type, path);
        String secret = auth.path("secretRef").asText("");
        check(type.equals("none") ? !auth.has("secretRef") :
                auth.path("secretRef").isTextual() && ID.matcher(secret).matches() && secrets.add(secret),
                path + "settings/auth/secretRef must be unique per provider");
        JsonNode list = p.path("models");
        check(list.isObject() && !list.isEmpty(), path + "models");
        String label = p.has("name") ? text(p, "name", 100, path) : id;
        list.properties().forEach(e -> {
            String alias = e.getKey();
            check(ID.matcher(alias).matches(), path + "models has an invalid alias");
            String loc = path + "models/" + alias + "/";
            addModel(id, alias, label, protocol, url, type, secret, e.getValue(), loc);
        });
    }

    private void addModel(String id, String alias, String label, String protocol, String url,
                          String legacyAuth, String legacySecret, JsonNode m, String loc) {
        boolean gemini = protocol.equals("gemini-content");
        fields(m, loc, "modelID", "name", "icon", "systemPrompt", "temperature", "topP",
                "maxTokens", "tokenField", "selectable", "request", "response");
        String upstream = text(m, "modelID", 256, loc);
        check(upstream.matches(gemini || m.path("request").path("path").asText().contains("{{model}}")
                ? "[A-Za-z0-9][A-Za-z0-9._-]*" : "[^\\s\\p{Cc}]+"), loc + "modelID");
        check(!m.has("selectable") || m.get("selectable").isBoolean(), loc + "selectable");
        check(!m.has("systemPrompt") || m.get("systemPrompt").isTextual(), loc + "systemPrompt");
        range(m, "temperature", 2, loc);
        range(m, "topP", 1, loc);
        JsonNode limit = m.path("maxTokens");
        check(!m.has("maxTokens") || (limit.isIntegralNumber() && limit.canConvertToInt() && limit.asInt() > 0),
                loc + "maxTokens");
        check(!m.has("tokenField") || (!gemini && m.has("maxTokens") &&
                Set.of("max_tokens", "max_completion_tokens").contains(m.get("tokenField").asText())),
                loc + "tokenField");
        String ref = id + "/" + alias;
        String icon = m.has("icon") ? text(m, "icon", 63, loc) : "";
        check(icon.isEmpty() || ID.matcher(icon).matches(), loc + "icon must be a local logo ID");
        var choice = new Choice(ref, m.has("name") ? text(m, "name", 100, loc) : upstream, label, icon, upstream);
        ObjectNode template;
        ModelMapping.HeaderSecret secret;
        if ("custom-json".equals(protocol) && legacyAuth == null
                && !m.has("temperature") && !m.has("topP")
                && !m.has("maxTokens") && !m.has("tokenField")) {
            secret = ModelMapping.validate(m, loc);
            template = m.deepCopy();
        } else {
            template = LegacyModelTemplates.normalize(protocol, legacyAuth, legacySecret, m, loc);
            secret = ModelMapping.validate(template, loc);
        }
        models.put(ref, new Target(ref, id, "custom-json", url,
                secret.secretRef(), secret.headerName(), secret.template(), template, choice));
    }

    // A shared {secret:name} may never point to a different baseURL or header format.
    private void validateSecretScopes() {
        Map<String, Target> owners = new HashMap<>();
        for (Target target : models.values()) {
            if (target.secretRef().isEmpty()) continue;
            Target existing = owners.putIfAbsent(target.secretRef(), target);
            if (existing != null) {
                check(target.sameCredentialScope(existing),
                        "Secret {secret:" + target.secretRef()
                                + "} cannot be reused with a different baseURL or header format.");
            }
        }
    }

    private static void validateUrl(String value, String path) {
        try {
            URI u = URI.create(value);
            String raw = u.getRawPath();
            check(u.getHost() != null && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()))
                    && u.getRawUserInfo() == null && u.getRawQuery() == null && u.getRawFragment() == null
                    && u.getPort() != 0 && u.getPort() <= 65535 && raw.matches("[a-zA-Z0-9._~/-]*")
                    && !raw.contains("..") && !raw.contains("//")
                    && !raw.replaceFirst("/+$", "").endsWith("/chat/completions"),
                    path + "baseURL must be an API root");
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Invalid " + path + "baseURL");
        }
    }

    private List<String> route(JsonNode node, String path) {
        List<String> refs = new ArrayList<>();
        refs.add(text(node, "model", 127, path));
        if (node.has("fallback")) {
            var extra = node.get("fallback");
            check(extra.isArray() && extra.size() <= 2, path + "fallback must have at most two entries");
            extra.forEach(f -> refs.add(f.asText()));
        }
        Set<String> endpoints = new HashSet<>();
        for (String ref : refs) {
            Target t = models.get(ref);
            check(t != null, path + "unknown model or fallback: " + ref);
            check(endpoints.add(t.normalizedUrl() + " " + t.options.path("modelID").asText()),
                    path + "duplicate model in route");
        }
        return List.copyOf(refs);
    }

    private static String text(JsonNode n, String field, int max, String path) {
        String s = n.path(field).textValue();
        check(s != null && !s.isBlank() && s.length() <= max, path + field);
        return s;
    }

    private static void range(JsonNode n, String field, int max, String path) {
        if (!n.has(field)) return;
        var value = n.path(field);
        check(value.isNumber() && value.asDouble() >= 0 && value.asDouble() <= max, path + field);
    }

    private static void fields(JsonNode node, String path, String... allowed) {
        check(node != null && node.isObject(), path + " must be an object");
        var names = Set.of(allowed);
        node.fieldNames().forEachRemaining(k -> check(names.contains(k), "Unknown field " + path + k));
    }

    static void check(boolean ok, String message) {
        if (!ok) throw new BadRequestException(message);
    }

    Map<String, List<String>> assignments() { return Map.copyOf(routes); }

    ObjectNode catalogDocument() {
        var doc = JSON.createObjectNode().put("version", 3);
        var entries = doc.putObject("models");
        targets().forEach(target -> entries.set(target.ref(), target.document()));
        return doc;
    }

    ObjectNode fullDocument() {
        var doc = catalogDocument();
        var defaultRoute = routes.get("default");
        doc.put("model", defaultRoute.getFirst());
        if (defaultRoute.size() > 1) doc.set("fallback", JSON.valueToTree(defaultRoute.subList(1, defaultRoute.size())));
        var taskNodes = JSON.createObjectNode();
        new TreeMap<>(routes).forEach((task, refs) -> {
            if ("default".equals(task)) return;
            var node = taskNodes.putObject(task);
            node.put("model", refs.getFirst());
            if (refs.size() > 1) node.set("fallback", JSON.valueToTree(refs.subList(1, refs.size())));
        });
        if (!taskNodes.isEmpty()) doc.set("tasks", taskNodes);
        return doc;
    }

    static AiRoutingConfig assemble(ObjectNode catalog, Map<String, List<String>> assignments) {
        check(assignments != null && assignments.containsKey("default"), "Choose a default model.");
        assignments.forEach((task, refs) -> {
            boolean global = "default".equals(task);
            check(global || TASKS.contains(task), "Unknown AI task.");
            check(refs != null && !refs.isEmpty() && refs.size() <= 3, "Choose one to three models for " + task);
            var route = global ? catalog : catalog.withObjectProperty("tasks").putObject(task);
            route.put("model", refs.getFirst());
            if (refs.size() > 1) route.set("fallback", JSON.valueToTree(refs.subList(1, refs.size())));
        });
        return parse(catalog.toString());
    }

    String json() { return root.toPrettyString(); }
    Collection<Target> targets() { return models.values(); }
    Target target(String ref) { return models.get(ref); }
    List<String> route(String task) { return routes.getOrDefault(task, routes.get("default")); }
    List<Choice> choices() {
        return targets().stream().filter(t -> t.options.path("selectable").asBoolean(true)).map(Target::choice).toList();
    }
    boolean selectable(String ref) {
        return models.containsKey(ref) && models.get(ref).options.path("selectable").asBoolean(true);
    }
}
