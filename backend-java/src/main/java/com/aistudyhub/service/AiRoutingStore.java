package com.aistudyhub.service;

import com.aistudyhub.exception.ConflictException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static com.aistudyhub.service.AiRoutingConfig.JSON;

@Repository
@RequiredArgsConstructor
public class AiRoutingStore {
    private static final int SINGLE_CONFIG_ID = 1;
    private final JdbcTemplate jdbc;

    record Snapshot(long revision, AiRoutingConfig config, JsonNode encrypted) {
        boolean legacy() { return revision == 0; }

        String savedKey(AiRoutingConfig.Target target) {
            if (config == null || target.secretRef().isEmpty()) return "";
            // A secret may only be reused when baseURL, header name and template all match.
            return config.targets().stream()
                    .filter(old -> target.sameCredentialScope(old))
                    .findFirst()
                    .map(old -> encrypted.path(old.secretRef()).asText(""))
                    .orElse("");
        }

        @Override public String toString() { return "Snapshot[revision=" + revision + "]"; }
    }


    Snapshot current() {
        var rows = jdbc.query("""
                SELECT revision, config_json, encrypted_keys FROM AI_PROVIDER_CONFIG WHERE config_id=?
                """, (rs, index) -> {
            try {
                return new Snapshot(rs.getLong(1),
                        AiRoutingConfig.parse(rs.getString(2)),
                        JSON.readTree(rs.getString(3)));
            } catch (IOException ex) {
                throw new IllegalStateException("Invalid saved AI configuration.");
            }
        }, SINGLE_CONFIG_ID);
        return rows.isEmpty() ? legacy() : rows.getFirst();
    }

    private Snapshot legacy() {
        // 1. Read-only fallback from deprecated AI_ROUTING_REVISION if it still holds rows.
        if (jdbc.queryForObject("SELECT CAST(to_regclass('ai_routing_revision') AS integer)", Integer.class) != null) {
            record Stored(long revision, ObjectNode catalog, JsonNode encrypted) {}
            var rows = jdbc.query("""
                    SELECT revision, config_json, encrypted_keys FROM AI_ROUTING_REVISION ORDER BY revision DESC LIMIT 1
                    """, (rs, index) -> {
                try {
                    return new Stored(rs.getLong(1), (ObjectNode) JSON.readTree(rs.getString(2)), JSON.readTree(rs.getString(3)));
                } catch (IOException ex) {
                    throw new IllegalStateException("Invalid saved legacy routing configuration.");
                }
            });
            if (!rows.isEmpty()) {
                var row = rows.getFirst();
                if (row.catalog().path("version").asInt() == 2) {
                    var models = row.catalog().putObject("models");
                    jdbc.query("""
                            SELECT model_ref, config_json FROM AI_MODEL_CONFIG
                            WHERE revision=? ORDER BY display_order
                            """, rs -> {
                        try {
                            models.set(rs.getString(1), JSON.readTree(rs.getString(2)));
                        } catch (IOException ex) {
                            throw new IllegalStateException("Invalid legacy model JSON in database.", ex);
                        }
                    }, row.revision());
                }
                var config = row.catalog().has("model")
                        ? AiRoutingConfig.parse(row.catalog().toString())
                        : AiRoutingConfig.assemble(row.catalog(), legacyAssignments(row.revision()));
                return new Snapshot(0, config, row.encrypted());
            }
        }

        // 2. Read-only fallback from the renamed 16-column legacy table before first save.
        String legacyTable = jdbc.queryForObject(
                "SELECT max(1) FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='ai_provider_config_legacy' AND column_name='connection_status'", Integer.class) != null
                ? "AI_PROVIDER_CONFIG_LEGACY" : null;
        if (legacyTable == null) return new Snapshot(0, null, JSON.createObjectNode());

        ObjectNode doc = JSON.createObjectNode().put("version", 1);
        var providers = doc.putObject("providers");
        var keys = JSON.createObjectNode();
        jdbc.query("""
                SELECT LOWER(provider), model_name, encrypted_api_key, temperature, max_tokens, top_p, system_prompt
                FROM %s WHERE enabled AND connection_status='active'
                    AND encrypted_api_key IS NOT NULL AND encrypted_api_key<>''
                    AND provider IN ('OPENAI','DEEPSEEK','GEMINI') ORDER BY priority, config_id
                """.formatted(legacyTable), rs -> {
            String id = rs.getString(1);
            if (providers.has(id)) return;
            boolean gemini = id.equals("gemini");
            String url = switch (id) {
                case "gemini" -> "https://generativelanguage.googleapis.com/v1beta";
                case "deepseek" -> "https://api.deepseek.com";
                default -> "https://api.openai.com/v1";
            };
            var p = providers.putObject(id);
            p.put("protocol", gemini ? "gemini-content" : "openai-chat");
            p.putObject("settings").put("baseURL", url).putObject("auth")
                    .put("type", gemini ? "x-goog-api-key" : "bearer").put("secretRef", id);
            keys.put(id, rs.getString(3));
            var m = p.putObject("models").putObject("default").put("modelID", rs.getString(2))
                    .put("temperature", rs.getBigDecimal(4)).put("maxTokens", rs.getInt(5)).put("topP", rs.getBigDecimal(6));
            if (rs.getString(7) != null) m.put("systemPrompt", rs.getString(7));
            if (doc.has("model")) doc.withArray("fallback").add(id + "/default");
            else doc.put("model", id + "/default");
        });
        return new Snapshot(0, providers.isEmpty() ? null : AiRoutingConfig.parse(doc.toString()), keys);
    }

    private Map<String, List<String>> legacyAssignments(long revision) {
        var routes = new LinkedHashMap<String, List<String>>();
        jdbc.query("""
                SELECT task_code, model_ref FROM AI_TASK_MODEL
                WHERE revision=? ORDER BY task_code, priority
                """, rs -> { routes.computeIfAbsent(rs.getString(1), ignored -> new ArrayList<>()).add(rs.getString(2)); },
                revision);
        return routes;
    }

    @Transactional
    public void publish(long expected, AiRoutingConfig config, JsonNode encrypted, int editor) {
        var savedKeys = JSON.createObjectNode();
        for (var target : config.targets()) {
            if (!target.secretRef().isEmpty() && !savedKeys.has(target.secretRef())) {
                String saved = encrypted.path(target.secretRef()).asText("");
                AiRoutingConfig.check(!saved.isEmpty(), "Missing saved credential for {secret:" + target.secretRef() + "}");
                savedKeys.put(target.secretRef(), saved);
            }
        }
        String fullJson = config.fullDocument().toString();
        String keysJson = savedKeys.toString();

        var existing = jdbc.queryForList("""
                SELECT revision FROM AI_PROVIDER_CONFIG WHERE config_id=? FOR UPDATE
                """, Long.class, SINGLE_CONFIG_ID);
        long currentRevision = existing.isEmpty() ? 0L : existing.getFirst();
        if (currentRevision != expected)
            throw new ConflictException("Another admin changed the configuration. Reload before publishing.");

        if (existing.isEmpty()) {
            jdbc.update("""
                    INSERT INTO AI_PROVIDER_CONFIG(config_id, revision, config_json, encrypted_keys, updated_by, updated_at)
                    VALUES(?, 1, ?, ?, ?, (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))
                    """, SINGLE_CONFIG_ID, fullJson, keysJson, editor);
        } else {
            jdbc.update("""
                    UPDATE AI_PROVIDER_CONFIG
                    SET revision = revision + 1, config_json = ?, encrypted_keys = ?, updated_by = ?, updated_at = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
                    WHERE config_id = ?
                    """, fullJson, keysJson, editor, SINGLE_CONFIG_ID);
        }
    }

    String preference(int user) {
        return jdbc.queryForList("SELECT model_ref FROM AI_USER_MODEL WHERE user_id=?", String.class, user)
                .stream().findFirst().orElse("");
    }

    @Transactional
    public void prefer(int user, String ref) {
        if (ref.isEmpty()) {
            jdbc.update("DELETE FROM AI_USER_MODEL WHERE user_id=?", user);
        } else {
            jdbc.update("""
                INSERT INTO ai_user_model(user_id, model_ref) VALUES (?, ?)
                ON CONFLICT (user_id) DO UPDATE SET model_ref=excluded.model_ref, updated_at=excluded.updated_at
                """, user, ref);
        }
    }
}
