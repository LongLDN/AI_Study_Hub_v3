package com.aistudyhub.controller;

import com.aistudyhub.dto.request.*;
import com.aistudyhub.dto.response.*;
import com.aistudyhub.service.ChatService;
import com.aistudyhub.service.ChatStream;
import java.util.UUID;
import com.aistudyhub.security.CurrentUser;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;
    private final CurrentUser currentUser;
    private final com.fasterxml.jackson.databind.ObjectMapper json;
    private record StreamKey(Integer user, UUID id) {}
    private final java.util.concurrent.ConcurrentMap<StreamKey, ChatStream> streams =
            new java.util.concurrent.ConcurrentHashMap<>();

    @PostMapping(value = "/stream/{id}", produces = "application/x-ndjson")
    public void stream(@PathVariable UUID id, @Valid @RequestBody ChatAskRequest req,
                       jakarta.servlet.http.HttpServletResponse response) {
        req.setUserId(currentUser.id());
        var key = new StreamKey(req.getUserId(), id);
        var stream = new ChatStream(response, json);
        if (streams.putIfAbsent(key, stream) != null) {
            response.setStatus(409);
            return;
        }
        response.setContentType("application/x-ndjson");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("X-Accel-Buffering", "no");
        try {
            stream.send("result", chatService.ask(req, stream));
        } catch (java.util.concurrent.CancellationException ignored) {
            // The browser stopped reading.
        } catch (RuntimeException failure) {
            if (!response.isCommitted()) throw failure;
            stream.send("error", "Could not complete this answer. Please try again.");
        } finally {
            streams.remove(key, stream);
        }
    }

    @DeleteMapping("/stream/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void stop(@PathVariable UUID id) {
        var stream = streams.get(new StreamKey(currentUser.id(), id));
        if (stream != null) stream.cancel();
    }

    @GetMapping("/sessions")
    public ResponseEntity<List<ChatSessionDto>> listSessions() {
        return ResponseEntity.ok(chatService.listSessions(currentUser.id()));
    }

    @PostMapping("/sessions")
    public ResponseEntity<ChatSessionDto> createSession(@Valid @RequestBody CreateChatSessionRequest req) {
        req.setUserId(currentUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(chatService.createSession(req));
    }

    @GetMapping("/sessions/{sessionId}/messages")
    public ResponseEntity<List<ChatMessageDto>> listMessages(@PathVariable Integer sessionId) {
        return ResponseEntity.ok(chatService.listMessages(sessionId, currentUser.id()));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<Void> deleteSession(@PathVariable Integer sessionId) {
        chatService.deleteSession(sessionId, currentUser.id());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/ask")
    public ResponseEntity<ChatAskResponse> ask(@Valid @RequestBody ChatAskRequest req) {
        req.setUserId(currentUser.id());
        return ResponseEntity.ok(chatService.ask(req));
    }
}
