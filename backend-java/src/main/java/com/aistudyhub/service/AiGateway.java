package com.aistudyhub.service;

import com.aistudyhub.exception.BadRequestException;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class AiGateway {
    private final WebClient internal;
    private final AiRoutingStore store;
    private final AiConfigCryptoService crypto;

    public AiGateway(@Qualifier("rawPythonAiWebClient") WebClient internal,
                     AiRoutingStore store, AiConfigCryptoService crypto) {
        this.internal = internal;
        this.store = store;
        this.crypto = crypto;
    }

    record Route(AiRoutingStore.Snapshot snapshot, String task, List<String> refs) {
        String cacheKey() {
            return snapshot.revision() + "|" + task + "|" + refs + "|" +
                    (snapshot.legacy() && snapshot.config() != null ? snapshot.config().json() : "");
        }
    }

    Route resolve(String task, String selected) {
        var saved = store.current();
        if (selected != null && !selected.isEmpty()) {
            if (!task.equals("chat") || saved.config() == null || !saved.config().selectable(selected))
                throw new BadRequestException("This model is no longer available. Choose another model or Auto.");
            return new Route(saved, task, List.of(selected));
        }
        return new Route(saved, task, saved.config() == null ? List.of() : saved.config().route(task));
    }

    Map<String, Object> invoke(String task, Object input) {
        return invoke(resolve(task, null), input);
    }

    Map<String, Object> invoke(Route route, Object input) {
        if (route.refs().isEmpty())
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Configure an AI model in AI Config first.");
        var targets = route.refs().stream().map(ref -> {
            var target = route.snapshot().config().target(ref);
            return target.runtime(crypto.decrypt(route.snapshot().savedKey(target)));
        }).toList();
        return routed(route.task(), targets, input);
    }

    Map<String, Object> test(ObjectNode target, String prompt) {
        return routed("test", List.of(target), Map.of("custom_prompt", prompt));
    }

    private Map<String, Object> routed(String task, List<ObjectNode> targets, Object input) {
        var body = Map.of("input", input, "runtime", AiRoutingConfig.JSON.convertValue(targets, List.class));
        try {
            int testSeconds = targets.getFirst().path("request").path("path").asText().endsWith("/interactions") ? 50 : 18;
            return post(internal, "/internal/v2/ai/" + task, body, testSeconds);
        } catch (org.springframework.web.reactive.function.client.WebClientResponseException e) {
            if ("quiz".equals(task)) {
                throw new BadRequestException(switch (e.getStatusCode().value()) {
                    case 429 -> "The quiz provider is busy. Please try again in a few minutes.";
                    case 504 -> "Quiz generation timed out. Try fewer questions or retry later.";
                    case 502 -> "The AI could not return a usable quiz. Please retry or select fewer questions.";
                    default -> "Quiz generation is temporarily unavailable. Please try again later.";
                });
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "AI service unavailable.");
        } catch (WebClientException e) {
            if ("quiz".equals(task)) throw new BadRequestException("The quiz service is not responding. Please try again later.");
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "AI service unavailable. Check the Python service and internal API key.");
        }
    }

    private Map<String, Object> post(WebClient client, String path, Object body, int testSeconds) {
        var request = client.post().uri(path).bodyValue(body);
        if (path.equals("/internal/v2/ai/quiz")) {
            // Python reserves up to 180 seconds across the configured quiz providers.
            request.httpRequest(http -> {
                reactor.netty.http.client.HttpClientRequest nativeRequest = http.getNativeRequest();
                nativeRequest.responseTimeout(Duration.ofSeconds(195));
            });
        }
        var response = request.retrieve()
                .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {});
        if (path.equals("/internal/v2/ai/test")) {
            response = response.timeout(Duration.ofSeconds(testSeconds), reactor.core.publisher.Mono.error(
                    new BadRequestException("No test result from the AI service within " + testSeconds + " seconds.")));
        }
        return response.block();
    }
}
