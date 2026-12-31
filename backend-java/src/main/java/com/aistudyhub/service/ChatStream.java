package com.aistudyhub.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import reactor.core.publisher.Sinks;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.CancellationException;

public final class ChatStream {
    private final HttpServletResponse response;
    private final ObjectMapper json;
    final Sinks.Empty<Void> cancelled = Sinks.empty();
    private volatile boolean stopped;
    private ChatEvidence evidence;
    private final StringBuilder header = new StringBuilder();
    private boolean checked;
    private boolean verified;

    void requireEvidence(ChatEvidence evidence) {
        this.evidence = evidence;
    }

    void delta(String chunk) {
        if (!checked) {
            header.append(chunk);
            int end = header.indexOf("\n");
            if (end < 0 && header.length() <= 4096) return;
            checked = true;
            verified = end > 0 && !evidence.verify(header.substring(0, end)).isEmpty();
            chunk = header.substring(end + 1);
            header.setLength(0);
        }
        if (verified && !chunk.isEmpty()) send("delta", chunk);
    }

    void suggestions(Object values) {
        if (verified) send("suggestions", values);
    }

    public ChatStream(HttpServletResponse response, ObjectMapper json) {
        this.response = response;
        this.json = json;
    }

    public void cancel() {
        stopped = true;
        cancelled.tryEmitEmpty();
    }

    void check() {
        if (stopped) throw new CancellationException();
    }

    public void send(String key, Object value) {
        check();
        try {
            var out = response.getOutputStream();
            out.write(json.writeValueAsBytes(Map.of(key, value)));
            out.write(10);
            out.flush();
        } catch (IOException disconnected) {
            cancel();
            throw new CancellationException();
        }
    }
}
