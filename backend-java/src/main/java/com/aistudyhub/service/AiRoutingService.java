package com.aistudyhub.service;

import com.aistudyhub.exception.BadRequestException;
import com.aistudyhub.exception.ConflictException;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.*;

import static com.aistudyhub.service.AiRoutingConfig.*;

@Service
@RequiredArgsConstructor
public class AiRoutingService {
    private final AiRoutingStore store;
    private final AiConfigCryptoService crypto;
    private final AiGateway gateway;
    private final SystemConfigService prompts;

    public record Draft(String json, Long revision, Map<String, String> keys, String ref) {
        @Override public String toString() { return "Draft[revision=" + revision + "]"; }
    }

    public record Catalog(List<Choice> models, String selectedModel, String defaultModel) {}

    public record TaskModel(String id, String name, String provider, String icon, String modelID, boolean selectable) {}
    public record TaskSettings(long revision, List<TaskModel> models, Map<String, List<String>> routes) {}
    public record TaskDraft(Long revision, Map<String, List<String>> routes) {}

    public TaskSettings tasks() {
        var active = store.current();
        var config = active.config();
        if (config == null) return new TaskSettings(active.revision(), List.of(), Map.of());
        var models = config.targets().stream().map(t -> new TaskModel(t.ref(), t.choice().name(),
                t.choice().provider(), t.choice().icon(), t.choice().modelID(), config.selectable(t.ref()))).toList();
        return new TaskSettings(active.revision(), models, config.assignments());
    }

    public TaskSettings saveTasks(TaskDraft draft, int editor) {
        check(draft != null && draft.revision() != null, "Missing model configuration version.");
        var active = store.current();
        if (active.revision() != draft.revision())
            throw new ConflictException("The model configuration changed. Reload before saving tasks.");
        check(active.config() != null, "Configure at least one AI model first.");
        var next = AiRoutingConfig.assemble(active.config().catalogDocument(), draft.routes());
        var keys = JSON.createObjectNode();
        for (var target : active.config().targets()) {
            if (!target.secretRef().isEmpty() && !keys.has(target.secretRef()))
                keys.put(target.secretRef(), active.savedKey(target));
        }
        store.publish(active.revision(), next, keys, editor);
        return tasks();
    }

    public Catalog catalog(int user) {
        var config = store.current().config();
        if (config == null) return new Catalog(List.of(), "", "");
        String preferred = store.preference(user);
        String defaultModel = config.route("chat").getFirst();
        return new Catalog(config.choices(), config.selectable(preferred) ? preferred : "",
                config.selectable(defaultModel) ? defaultModel : "");
    }

    public void prefer(int user, String ref) {
        var config = store.current().config();
        check(ref != null && (ref.isEmpty() || config != null && config.selectable(ref)), "Unavailable model.");
        store.prefer(user, ref);
    }

    public Map<String, Object> editor() {
        var active = store.current();
        var config = active.config();
        List<String> saved = new ArrayList<>();
        active.encrypted().fieldNames().forEachRemaining(saved::add);
        return Map.of("json", config == null ? "" : config.fullDocument().toPrettyString(),
                "revision", active.revision(), "savedKeys", saved,
                "masterKeyConfigured", crypto.isConfigured());
    }

    public List<String> validate(Draft draft) {
        return parse(draft).targets().stream().map(Target::ref).toList();
    }

    private AiRoutingConfig parse(Draft draft) {
        check(draft != null && draft.revision() != null, "Missing draft revision.");
        var config = AiRoutingConfig.parse(draft.json());
        check(draft.keys() == null || draft.keys().isEmpty() || crypto.isConfigured(),
                "Set AI_CONFIG_MASTER_KEY before saving API credentials.");
        return config;
    }

    private String key(Draft draft, AiRoutingStore.Snapshot source, Target target) {
        if (target.secretRef().isEmpty()) return "";
        String supplied = draft.keys() == null ? null : draft.keys().get(target.secretRef());
        String key = supplied == null ? "" : supplied.strip();
        if (key.isEmpty()) key = crypto.decrypt(source.savedKey(target));
        check(key != null && key.matches("[!-~]{1,4096}"),
                "Enter a valid API key for {secret:" + target.secretRef() + "}. Saved keys are tied to the original endpoint.");
        return key;
    }

    public Map<String, Object> test(Draft draft) {
        var config = parse(draft);
        var target = config.target(draft.ref());
        check(target != null, "Unknown model.");
        var runtime = target.runtime(key(draft, store.current(), target));
        return testRuntime(target, runtime, null);
    }

    private Map<String, Object> testRuntime(Target target, ObjectNode runtime, String testPrompt) {
        String prompt = testPrompt == null || testPrompt.isBlank() ? prompts.prompt("prompt.connection_test") : testPrompt;
        check(prompt.length() <= 4000, "Test prompt must be at most 4000 characters.");
        long start = System.nanoTime();
        var result = gateway.test(runtime, prompt);
        if (result == null || !Boolean.TRUE.equals(result.get("valid"))) {
            throw new BadRequestException(result == null ? "No response from AI service." :
                    String.valueOf(result.getOrDefault("message", "Connection test failed.")));
        }
        return Map.of("ref", target.ref(), "latencyMs", (System.nanoTime() - start) / 1_000_000,
                "reportedModelID", result.getOrDefault("reportedModelID", ""));
    }

    public Map<String, Object> publish(Draft draft, int editor) {
        var config = parse(draft);
        var active = store.current();
        var encrypted = JSON.createObjectNode();
        for (var target : config.targets()) {
            String key = key(draft, active, target);
            if (!key.isEmpty() && !encrypted.has(target.secretRef()))
                encrypted.put(target.secretRef(), crypto.encrypt(key));
        }
        store.publish(draft.revision(), config, encrypted, editor);
        return editor();
    }

    public record ModelDraft(Long revision, String ref, String json, String key, String testPrompt) {
        public ModelDraft(Long revision, String ref, String json, String key) {
            this(revision, ref, json, key, null);
        }
        @Override public String toString() { return "ModelDraft[ref=" + ref + "]"; }
    }

    public Map<String, Object> models() {
        var snapshot = store.current();
        var config = snapshot.config();
        var items = new ArrayList<Map<String, Object>>();
        if (config != null) {
            for (var target : config.targets()) {
                items.add(Map.of("ref", target.ref(), "config", JSON.convertValue(target.document(), Map.class),
                        "secretRef", target.secretRef(),
                        "hasKey", !snapshot.savedKey(target).isEmpty()));
            }
        }
        return Map.of("revision", snapshot.revision(), "models", items,
                "defaultModel", config == null ? "" : config.route("default").getFirst());
    }

    private AiRoutingStore.Snapshot forEdit(ModelDraft draft) {
        check(draft != null && draft.revision() != null && draft.ref() != null, "Missing model reference or revision.");
        var active = store.current();
        if (active.revision() != draft.revision())
            throw new ConflictException("The configuration changed. Reload before editing this model.");
        return active;
    }

    private AiRoutingConfig changeOne(AiRoutingStore.Snapshot active, ModelDraft draft, boolean delete) {
        var catalog = JSON.createObjectNode().put("version", 3);
        var docs = catalog.putObject("models");
        Map<String, List<String>> routes = new LinkedHashMap<>();
        if (active.config() != null) {
            active.config().targets().forEach(t -> docs.set(t.ref(), t.document()));
            routes.putAll(active.config().assignments());
        }
        String ref = draft.ref();
        if (delete) {
            check(docs.remove(ref) != null && !docs.isEmpty(), "Keep at least one model.");
            routes.replaceAll((task, refs) -> refs.stream().filter(r -> !ref.equals(r)).toList());
            routes.values().removeIf(List::isEmpty);
        } else {
            check(draft.json() != null && draft.json().length() <= 131072, "Expected a model JSON object up to 128 KiB.");
            try {
                var node = JSON.readTree(draft.json());
                check(node != null && node.isObject(), "Enter one model JSON object.");
                check("custom-json".equals(node.path("protocol").asText("custom-json")),
                        "Use the JSON request and response templates.");
                check(!node.has("auth"), "Remove auth and use request.headers with {secret:<name>}.");
                check(!node.has("temperature") && !node.has("topP") && !node.has("maxTokens") && !node.has("tokenField"),
                        "Set generation parameters inside request.body.");
                ((ObjectNode) node).put("protocol", "custom-json");
                docs.set(ref, node);
            } catch (com.fasterxml.jackson.core.JsonProcessingException ex) {
                throw new BadRequestException("Invalid or duplicate JSON field at line " + ex.getLocation().getLineNr());
            }
        }
        routes.putIfAbsent("default", List.of(docs.fieldNames().next()));
        return AiRoutingConfig.assemble(catalog, routes);
    }

    // Convert the Jackson 2 tree before Spring MVC serializes the response.
    public Map<String, Object> validatedDocument(ModelDraft draft) {
        return JSON.convertValue(validateModel(draft), new com.fasterxml.jackson.core.type.TypeReference<>() {});
    }

    public ObjectNode validateModel(ModelDraft draft) {
        var config = changeOne(forEdit(draft), draft, false);
        return config.target(draft.ref()).document();
    }

    private String modelKey(AiRoutingStore.Snapshot snapshot, Target target, String supplied) {
        if (target.secretRef().isEmpty()) return "";
        check(crypto.isConfigured(), "Set AI_CONFIG_MASTER_KEY before saving API credentials.");
        String key = supplied == null ? "" : supplied.strip();
        if (key.isEmpty()) key = crypto.decrypt(snapshot.savedKey(target));
        check(key != null && key.matches("[!-~]{1,4096}"),
                "Enter an API key for {secret:" + target.secretRef() + "}.");
        return key;
    }

    public Map<String, Object> testModel(ModelDraft draft) {
        var active = forEdit(draft);
        var target = changeOne(active, draft, false).target(draft.ref());
        return testRuntime(target, target.runtime(modelKey(active, target, draft.key())), draft.testPrompt());
    }

    public Map<String, Object> saveModel(ModelDraft draft, int editor, boolean delete) {
        var active = forEdit(draft);
        var next = changeOne(active, draft, delete);
        var encrypted = JSON.createObjectNode();
        String editedSecret = delete ? "" : next.target(draft.ref()).secretRef();
        for (var target : next.targets()) {
            if (delete || !target.secretRef().equals(editedSecret)) {
                if (!target.secretRef().isEmpty() && !encrypted.has(target.secretRef())) {
                    encrypted.put(target.secretRef(), active.savedKey(target));
                }
                continue;
            }
            if (!target.ref().equals(draft.ref())) continue;
            String key = modelKey(active, target, draft.key());
            if (!key.isEmpty()) encrypted.put(target.secretRef(), crypto.encrypt(key));
        }
        store.publish(active.revision(), next, encrypted, editor);
        return models();
    }
}
