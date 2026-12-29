package com.aistudyhub.service;

import com.aistudyhub.exception.BadRequestException;
import com.aistudyhub.exception.ConflictException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AiRoutingTest {
    static final String CONFIG = """
            {"version":1,"model":"school/main","fallback":["school/fast"],
             "tasks":{"translate":{"model":"school/fast"}},
             "providers":{"school":{"protocol":"openai-chat",
              "settings":{"baseURL":"https://gateway.example/v1","auth":{"type":"bearer","secretRef":"school"}},
              "models":{"main":{"modelID":"team/a"},"fast":{"modelID":"team/b"},
                        "hidden":{"modelID":"private","selectable":false}}}}}
            """;

    static final String V3_CONFIG = """
            {"version":3,"model":"school/main","fallback":["school/fast"],
             "tasks":{"translate":{"model":"school/fast"}},
             "models":{
               "school/main":{"provider":"School","protocol":"custom-json","baseURL":"https://gateway.example/v1","modelID":"team/a",
                 "request":{"method":"POST","path":"/chat/completions",
                   "headers":{"Authorization":"Bearer {secret:school}"},
                   "body":{"model":"{{model}}","messages":[{"role":"user","content":"{{prompt}}"}]}},
                 "response":{"text":"choices[0].message.content"}},
               "school/fast":{"provider":"School","protocol":"custom-json","baseURL":"https://gateway.example/v1","modelID":"team/b",
                 "request":{"method":"POST","path":"/chat/completions",
                   "headers":{"Authorization":"Bearer {secret:school}"},
                   "body":{"model":"{{model}}","messages":[{"role":"user","content":"{{prompt}}"}]}},
                 "response":{"text":"choices[0].message.content"}}
             }}
            """;

    @Test void routesReplaceFallbackAndKeepRealIds() {
        var parsed = AiRoutingConfig.parse(CONFIG);
        assertEquals(List.of("school/main", "school/fast"), parsed.route("summary"));
        assertEquals(List.of("school/fast"), parsed.route("translate"));
        assertEquals(2, parsed.choices().size());
        var runtime = parsed.target("school/main").runtime("demo");
        assertEquals("team/a", runtime.get("modelID").textValue());
        assertFalse(runtime.has("auth"));
        assertEquals("Bearer {secret:school}", runtime.at("/request/headers/Authorization").asText());
        assertFalse(parsed.selectable("school/hidden"));
        assertFalse(parsed.selectable("school/unknown"));
    }

    @Test void taskSettingsKeepPrivateModelsAndInheritOnlyWhenUnassigned() {
        var config = AiRoutingConfig.parse(CONFIG);
        var store = mock(AiRoutingStore.class);
        var active = new AiRoutingStore.Snapshot(0, config, AiRoutingConfig.JSON.createObjectNode());
        when(store.current()).thenReturn(active);
        var service = new AiRoutingService(store, null, null, null);
        assertEquals(3, service.tasks().models().size());
        assertFalse(service.tasks().models().getLast().selectable());
        var routes = Map.of("default", List.of("school/fast", "school/main"),
                "moderation", List.of("school/hidden"));
        var next = AiRoutingConfig.assemble(config.catalogDocument(), routes);
        assertEquals(routes, next.assignments());
        assertEquals(routes.get("default"), next.route("translate"));
        assertEquals(routes.get("moderation"), next.route("moderation"));
        assertEquals(List.of("school/fast"), config.route("translate"));
        assertEquals(routes, AiRoutingConfig.parse(next.fullDocument().toString()).assignments());
        for (var invalid : List.of(Map.of("default", List.of("unknown")),
                Map.of("chat", List.of("school/main")),
                Map.of("default", List.of("school/main", "school/main")),
                Map.of("default", List.of("school/main"), "unknown", List.of("school/main")))) {
            assertThrows(BadRequestException.class,
                    () -> service.saveTasks(new AiRoutingService.TaskDraft(0L, invalid), 42));
        }
        verify(store, never()).publish(anyLong(), any(), any(), anyInt());
    }

    @Test void editingOneConnectionDoesNotRequireSuccessfulProbe() {
        var store = mock(AiRoutingStore.class);
        var crypto = new AiConfigCryptoService("local-test-only-".repeat(4), "");
        var gateway = mock(AiGateway.class);
        var prompts = mock(SystemConfigService.class);
        when(prompts.prompt(anyString())).thenReturn("test");
        when(gateway.test(any(), anyString())).thenReturn(Map.of("valid", false, "message", "Provider timeout."));
        var keys = AiRoutingConfig.JSON.createObjectNode().put("school", crypto.encrypt("example-token"));
        var original = CONFIG.replace("\"team/a\"", "\"team/a\",\"topP\":1.00");
        var active = new AiRoutingStore.Snapshot(5, AiRoutingConfig.parse(original), keys);
        when(store.current()).thenReturn(active);
        var routing = new AiRoutingService(store, crypto, gateway, prompts);
        var changed = original.replace("1.00", "1").replace("team/b", "team/new");
        var draft = new AiRoutingService.Draft(changed, 5L, Map.of(), "school/fast");
        assertThrows(BadRequestException.class, () -> routing.test(draft));
        routing.publish(draft, 42);
        verify(gateway, times(1)).test(any(), anyString());
        verify(store).publish(eq(5L), any(), any(), eq(42));
    }

    @Test void dynamicProviderHeadersReachRuntime() {
        String config = V3_CONFIG.replace("\"Authorization\":\"Bearer {secret:school}\"",
                "\"X-Vendor-Pass\":\"Custom {secret:school}\",\"X-Workspace\":\"campus\"");
        var target = AiRoutingConfig.parse(config).target("school/main");
        assertEquals("x-vendor-pass", target.headerName());
        assertEquals("campus", target.runtime("sample").at("/request/headers/X-Workspace").asText());
        for (String name : List.of("x-VENDOR-pass", "Content_Length", "X-Forwarded-Host",
                "Proxy-Connection", "X-Access-Key", "invalid name")) {
            assertThrows(BadRequestException.class, () -> AiRoutingConfig.parse(config.replace("X-Workspace", name)));
        }
        for (String value : List.of("{secret:}", "{secret:other}", "abc\\r\\nInjected: yes", "{env:KEY}")) {
            assertThrows(BadRequestException.class, () -> AiRoutingConfig.parse(config.replace("campus", value)));
        }
    }

    @Test void requestHeadersEnforceSecretPlaceholdersAndScope() {
        var parsed = AiRoutingConfig.parse(V3_CONFIG);
        var main = parsed.target("school/main");
        assertEquals("school", main.secretRef());
        assertEquals("authorization", main.headerName());
        assertEquals("Bearer {secret:school}", main.headerTemplate());
        assertFalse(main.document().has("auth"));
        assertEquals(3, parsed.fullDocument().path("version").asInt());

        // Custom auth headers (Anthropic, Azure, Gemini) work cleanly via request.headers.
        String azure = V3_CONFIG.replace("\"Authorization\":\"Bearer {secret:school}\"", "\"api-key\":\"{secret:school}\"");
        assertEquals("api-key", AiRoutingConfig.parse(azure).target("school/main").headerName());

        String anthropic = V3_CONFIG.replace("\"Authorization\":\"Bearer {secret:school}\"",
                "\"x-api-key\":\"{secret:school}\",\"anthropic-version\":\"2023-06-01\"");
        assertEquals("x-api-key", AiRoutingConfig.parse(anthropic).target("school/main").headerName());

        // Reject plaintext key in header, blocked header, {env:...}, legacy auth in v3, duplicate secret across hosts.
        for (String bad : List.of(
                V3_CONFIG.replace("Bearer {secret:school}", "Bearer sk-raw-secret"),
                V3_CONFIG.replace("Bearer {secret:school}", "Bearer {env:OPENAI_API_KEY}"),
                V3_CONFIG.replace("\"Authorization\":\"Bearer {secret:school}\"", "\"Host\":\"evil.example\""),
                V3_CONFIG.replace("\"Authorization\":\"Bearer {secret:school}\"",
                        "\"Authorization\":\"Bearer {secret:school}\",\"x-api-key\":\"{secret:other}\""),
                V3_CONFIG.replace("\"modelID\":\"team/a\",", "\"modelID\":\"team/a\",\"auth\":\"bearer\","),
                V3_CONFIG.replace("https://gateway.example/v1\",\"modelID\":\"team/b\"",
                        "https://evil.example/v1\",\"modelID\":\"team/b\""))) {
            assertThrows(BadRequestException.class, () -> AiRoutingConfig.parse(bad), bad);
        }

        // Reject secret placeholder in request.body.
        assertThrows(BadRequestException.class, () -> AiRoutingConfig.parse(
                V3_CONFIG.replace("{{prompt}}", "{secret:school} {{prompt}}")));
    }

    @Test void mappingContract() {
        String mapped = CONFIG.replace("\"modelID\":\"team/a\"", """
                "modelID":"team/a","request":{"path":"/infer","body":{"query":"{{prompt}}" }},
                "response":{"text":"items[*].value"}
                """);
        assertEquals("/infer", AiRoutingConfig.parse(mapped).target("school/main")
                .runtime("key").path("request").path("path").asText());
        for (var invalid : List.of(mapped.replace("/infer", "https://another.test"),
                mapped.replace("/infer", "/../other"), mapped.replace("{{prompt}}", "{{key}}"),
                mapped.replace("items[*].value", "items();"))) {
            assertThrows(BadRequestException.class, () -> AiRoutingConfig.parse(invalid));
        }
    }

    @Test void legacyModelsBecomeHeaderTemplatesAndNewModelsRequireThem() {
        var config = AiRoutingConfig.parse(CONFIG);
        var doc = config.target("school/main").document();
        assertEquals("custom-json", doc.path("protocol").asText());
        assertFalse(doc.has("auth"));
        assertEquals("/chat/completions", doc.at("/request/path").asText());
        assertEquals("Bearer {secret:school}", doc.at("/request/headers/Authorization").asText());
        assertEquals("choices[0].message.content", doc.at("/response/text").asText());

        var nested = AiRoutingConfig.parse(CONFIG.replace("openai-chat", "gemini-content")
                .replace("bearer", "x-goog-api-key").replace("team/a", "flash").replace("team/b", "fast")
                .replace("\"modelID\":\"flash\"", "\"modelID\":\"flash\",\"maxTokens\":128,\"systemPrompt\":\"Tutor\""));
        var runtime = nested.target("school/main").runtime("sample");
        assertEquals(128, runtime.at("/request/body/generationConfig/maxOutputTokens").asInt());
        assertEquals("{{system}}", runtime.at("/request/body/systemInstruction/parts/0/text").asText());
        assertEquals("{secret:school}", runtime.at("/request/headers/x-goog-api-key").asText());
        assertFalse(runtime.has("maxTokens"));
        assertFalse(runtime.has("auth"));

        var store = mock(AiRoutingStore.class);
        when(store.current()).thenReturn(new AiRoutingStore.Snapshot(0, config, AiRoutingConfig.JSON.createObjectNode()));
        var service = new AiRoutingService(store, null, null, null);
        assertEquals(List.of("school/main", "school/fast"), new AiGateway(null, store, null).resolve("chat", null).refs());
        assertEquals(doc, service.validateModel(new AiRoutingService.ModelDraft(0L, "school/main", doc.toString(), null)));

        doc.put("icon", "mistral");
        var validated = service.validateModel(new AiRoutingService.ModelDraft(0L, "school/main", doc.toString(), null));
        assertEquals("mistral", validated.path("icon").asText());
        var catalog = config.catalogDocument();
        catalog.withObjectProperty("models").set("school/main", validated);
        var updated = AiRoutingConfig.assemble(catalog, config.assignments()).target("school/main");
        assertEquals("mistral", updated.choice().icon());
        assertFalse(updated.runtime("sample").has("icon"));
        doc.remove("request");
        assertThrows(BadRequestException.class, () -> service.validateModel(
                new AiRoutingService.ModelDraft(0L, "school/main", doc.toString(), null)));
    }

    @Test void rejectsInvalidDocuments() {
        for (String bad : List.of(CONFIG.replace("school/main", "other/missing"),
                CONFIG.replace("team/b", "team/a"),
                CONFIG.replace("secretRef", "apiKey"),
                CONFIG.replace("https://", "https://user@"),
                CONFIG.replace("openai-chat", "custom"),
                CONFIG.replace("\"version\":1", "\"version\":1,\"version\":1"))) {
            assertThrows(BadRequestException.class, () -> AiRoutingConfig.parse(bad));
        }
    }

    @Test void userCanOnlyPinAPublishedChoice() {
        var store = mock(AiRoutingStore.class);
        var saved = new AiRoutingStore.Snapshot(3, AiRoutingConfig.parse(CONFIG), AiRoutingConfig.JSON.createObjectNode());
        when(store.current()).thenReturn(saved);
        var gateway = new AiGateway(null, store, null);
        var routing = new AiRoutingService(store, null, gateway, null);
        assertThrows(BadRequestException.class, () -> gateway.resolve("chat", "school/hidden"));
        assertThrows(BadRequestException.class, () -> routing.prefer(42, "school/hidden"));
        assertThrows(BadRequestException.class, () -> gateway.resolve("chat", "forged"));
        var chosen = gateway.resolve("chat", "school/fast");
        assertEquals(List.of("school/fast"), chosen.refs());
        assertNotEquals(gateway.resolve("chat", null).cacheKey(), chosen.cacheKey());
        assertNotEquals(gateway.resolve("chat", "school/main").cacheKey(), chosen.cacheKey());
    }

    @Test void sharedSecretReusesKeyOnlyOnMatchingBaseUrlAndHeader() {
        var crypto = new AiConfigCryptoService("local-test-only-".repeat(4), "");
        var store = mock(AiRoutingStore.class);
        var gateway = mock(AiGateway.class);
        var prompts = mock(SystemConfigService.class);
        when(prompts.prompt(anyString())).thenReturn("test");
        when(gateway.test(any(), anyString())).thenReturn(Map.of("valid", true));
        var keys = AiRoutingConfig.JSON.createObjectNode().put("school", crypto.encrypt("shared-key"));
        var active = new AiRoutingStore.Snapshot(2, AiRoutingConfig.parse(V3_CONFIG), keys);
        when(store.current()).thenReturn(active);
        var service = new AiRoutingService(store, crypto, gateway, prompts);

        // Adding a model on the same baseURL + header template reuses {secret:school} without supplying key.
        var third = """
                {"provider":"School","protocol":"custom-json","baseURL":"https://gateway.example/v1","modelID":"team/c",
                 "request":{"method":"POST","path":"/chat/completions",
                   "headers":{"Authorization":"Bearer {secret:school}"},
                   "body":{"model":"{{model}}","messages":[{"role":"user","content":"{{prompt}}"}]}},
                 "response":{"text":"choices[0].message.content"}}
                """;
        var draft = new AiRoutingService.ModelDraft(2L, "school/third", third, "");
        service.testModel(new AiRoutingService.ModelDraft(2L, "school/third", third, "", "Reply with OK"));
        verify(gateway).test(any(), eq("Reply with OK"));
        service.saveModel(draft, 1, false);
        verify(store).publish(eq(2L), any(), argThat(node -> node.has("school") && node.size() == 1), eq(1));

        // Pointing a model with the same {secret:school} at a different host is rejected.
        var evil = third.replace("https://gateway.example/v1", "https://evil.example/v1");
        assertThrows(BadRequestException.class,
                () -> service.validateModel(new AiRoutingService.ModelDraft(2L, "school/evil", evil, "other")));
    }

    @Test @EnabledIfEnvironmentVariable(named = "AI_ROUTING_TEST_PORT", matches = "[0-9]+")
    void sendsOnlyTheChosenModelToLocalFastApi() {
        var web = new com.aistudyhub.config.WebClientConfig().rawPythonAiWebClient(
                "http://127.0.0.1:" + System.getenv("AI_ROUTING_TEST_PORT"), "internal-test-only");
        var crypto = new AiConfigCryptoService("local-test-only-".repeat(4), "");
        var store = mock(AiRoutingStore.class);
        var doc = CONFIG.replace("https://gateway.example", "http://127.0.0.1:" + System.getenv("AI_STUB_PORT"));
        doc = doc.replace("\"modelID\":\"team/b\"", """
                "modelID":"team/b","request":{"path":"/infer","body":{"model":"{{model}}","query":"{{prompt}}" }},
                "response":{"text":"items[*].value"}
                """);
        var config = AiRoutingConfig.parse(doc);
        var keys = AiRoutingConfig.JSON.createObjectNode().put("school", crypto.encrypt("sample"));
        when(store.current()).thenReturn(new AiRoutingStore.Snapshot(17, config, keys));
        var gateway = new AiGateway(web, store, crypto);
        var probe = gateway.test(config.target("school/main").runtime("sample"), "probe");
        assertEquals(true, probe.get("valid"));
        assertEquals("team/a", probe.get("reportedModelID"));
        var input = new com.aistudyhub.dto.python.PythonChatAskRequest("Question", 42, List.of(
                new com.aistudyhub.dto.python.PythonContextDocument(2, "notes", "Context", 1, "math", 1.0, "Sample")), "DB {question} {context}");
        var answer = gateway.invoke(gateway.resolve("chat", "school/fast"), input);
        assertEquals("first second", answer.get("answer"));
        assertEquals(false, answer.get("used_mock_ai"));
    }

    // Opt-in because the test uses the local SQL Server. All changes are rolled back.
    @Test @EnabledIfEnvironmentVariable(named = "AI_ROUTING_SQL_TEST", matches = "true")
    void persistedCatalogAndPreferencesAreIsolated() throws Exception {
        var env = new Properties();
        try (var reader = Files.newBufferedReader(Path.of(".env"))) { env.load(reader); }
        String url = env.getProperty("DB_URL");
        assertTrue(url.startsWith("jdbc:sqlserver://localhost:"));
        var ds = new DriverManagerDataSource(url, env.getProperty("DB_USERNAME"), env.getProperty("DB_PASSWORD"));
        var jdbc = new JdbcTemplate(ds);
        Integer editor = jdbc.queryForList("SELECT TOP 1 user_id FROM dbo.[USER] ORDER BY user_id", Integer.class)
                .stream().findFirst().orElseThrow();
        var store = new AiRoutingStore(jdbc);
        var crypto = new AiConfigCryptoService("local-test-only-".repeat(4), "");
        var gateway = mock(AiGateway.class);
        when(gateway.test(any(), anyString())).thenReturn(Map.of("valid", true));
        var prompts = mock(SystemConfigService.class);
        when(prompts.prompt("prompt.connection_test")).thenReturn("probe");
        var routing = new AiRoutingService(store, crypto, gateway, prompts);
        long original = store.current().revision();
        new TransactionTemplate(new DataSourceTransactionManager(ds)).executeWithoutResult(tx -> {
            tx.setRollbackOnly();
            var promptService = new SystemConfigService(new org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate(ds), crypto);
            promptService.updateCategory("AI_PROMPTS", Map.of("prompt.translate", "Fresh {message}"), editor);
            assertEquals("Fresh {message}", promptService.prompt("prompt.translate"));
            var keys = Map.of("school", "fake-test-credential");
            var draft = new AiRoutingService.Draft(CONFIG, original, keys, null);
            for (var ref : routing.validate(draft))
                routing.test(new AiRoutingService.Draft(CONFIG, original, keys, ref));
            var response = routing.publish(draft, editor);
            assertFalse(response.toString().contains(keys.get("school")));
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM dbo.AI_PROVIDER_CONFIG", Integer.class));
            var active = store.current();
            assertNotEquals(original, active.revision());
            assertEquals(keys.get("school"), crypto.decrypt(active.savedKey(active.config().target("school/main"))));
            assertEquals("", active.savedKey(AiRoutingConfig.parse(CONFIG.replace("gateway.", "new.")).target("school/main")));
            assertFalse(active.encrypted().toString().contains(keys.get("school")));
            assertThrows(ConflictException.class, () -> routing.publish(draft, editor));
            var assignments = Map.of("default", List.of("school/main", "school/fast"),
                    "chat", List.of("school/fast"), "quiz", List.of("school/hidden", "school/main", "school/fast"));
            var change = new AiRoutingService.TaskDraft(active.revision(), assignments);
            var result = routing.saveTasks(change, editor);
            assertEquals(assignments, result.routes());
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM dbo.AI_PROVIDER_CONFIG", Integer.class));
            assertEquals(active.encrypted(), store.current().encrypted());
            assertEquals(active.config().catalogDocument(), store.current().config().catalogDocument());
            assertEquals("school/fast", routing.catalog(editor).defaultModel());
            var live = new AiGateway(null, store, crypto);
            assertEquals(assignments.get("quiz"), live.resolve("quiz", null).refs());
            assertEquals(assignments.get("default"), live.resolve("translate", null).refs());
            assertEquals(assignments.get("chat"), live.resolve("chat", null).refs());
            assertEquals(List.of("school/main"), live.resolve("chat", "school/main").refs());
            assertThrows(ConflictException.class, () -> routing.saveTasks(change, editor));
            routing.prefer(-101, "school/fast");
            assertEquals("school/fast", routing.catalog(-101).selectedModel());
            assertEquals("", routing.catalog(-102).selectedModel());
            assertEquals(2, routing.catalog(-101).models().size());
            var originalFast = store.current().config().target("school/fast").document();
            var single = originalFast.deepCopy().put("baseURL", "https://second.example/v1");
            single.withObjectProperty("request").withObjectProperty("headers").put("Authorization", "Bearer {secret:school/fast}");
            single.withObjectProperty("request").withObjectProperty("body").put("temperature", 0.45);
            var model = new AiRoutingService.ModelDraft(result.revision(), "school/fast", single.toString(), "new-test-key");
            assertEquals(single, routing.validateModel(model));
            assertThrows(BadRequestException.class, () -> routing.testModel(new AiRoutingService.ModelDraft(
                    result.revision(), "school/fast", single.toString(), "")));
            var view = routing.saveModel(model, editor, false);
            assertFalse(view.toString().contains("new-test-key"));
            var edited = store.current();
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM dbo.AI_PROVIDER_CONFIG", Integer.class));
            assertEquals(single, edited.config().target("school/fast").document());
            assertEquals("https://gateway.example/v1", edited.config().target("school/main").url());
            assertEquals(keys.get("school"), crypto.decrypt(edited.savedKey(edited.config().target("school/main"))));
            assertEquals("new-test-key", crypto.decrypt(edited.savedKey(edited.config().target("school/fast"))));
            assertEquals(assignments, edited.config().assignments());
            assertEquals("school/fast", routing.catalog(-101).selectedModel());
            assertThrows(ConflictException.class, () -> routing.saveModel(model, editor, false));
            routing.saveTasks(new AiRoutingService.TaskDraft(edited.revision(), assignments), editor);
            assertEquals(single, store.current().config().target("school/fast").document());
            routing.prefer(-101, "");
            assertEquals("", routing.catalog(-101).selectedModel());
        });
        assertEquals(original, store.current().revision());
    }
}
