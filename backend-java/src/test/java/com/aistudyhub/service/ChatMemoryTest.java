package com.aistudyhub.service;

import com.aistudyhub.dto.response.ChatMessageDto;
import com.aistudyhub.dto.request.ChatAskRequest;
import com.aistudyhub.dto.response.ChatSessionDto;
import com.aistudyhub.repository.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.ArrayList;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.assertThrows;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

class ChatMemoryTest {
    @Test void regenerationOnlyReplacesLastAnswerAfterCompletion() {
        var sessions = mock(ChatSessionRepository.class);
        var messages = mock(ChatMessageRepository.class);
        var cache = mock(AiChatCacheRepository.class);
        var gateway = mock(AiGateway.class);
        var route = mock(AiGateway.Route.class);
        var summaries = mock(AiSummaryRepository.class);
        when(summaries.findForChatContext(20, List.of(), List.of(1))).thenReturn(List.of(
                new com.aistudyhub.model.SummaryHit(1, "Routing.pdf", null, 7, "NWC", "Networks",
                        "Routing selects paths", "COMPLETED", null, "PRIVATE", 1.0)));
        var service = new ChatService(sessions, messages, summaries, cache,
                mock(AiQueryTranslationCacheRepository.class), mock(AiUsageLogRepository.class),
                mock(DocumentService.class), gateway, new ObjectMapper(), null, mock(SystemConfigService.class));
        var request = new ChatAskRequest();
        request.setUserId(20);
        request.setSessionId(9);
        request.setDocumentIds(List.of(1));
        request.setMessage("Routing");
        request.setRegenerate(true);
        when(sessions.findById(9)).thenReturn(Optional.of(new ChatSessionDto(9, 20, 1, "Chat", null, null)));
        when(messages.recent(9)).thenReturn(List.of(
                new ChatMessageDto(2, 9, "assistant", "Old", null, null),
                new ChatMessageDto(1, 9, "user", "Routing", null, null)));
        when(gateway.resolve("chat", null)).thenReturn(route);
        var stream = new ChatStream(new org.springframework.mock.web.MockHttpServletResponse(), new ObjectMapper());
        when(gateway.invoke(eq(route), any(), eq(stream))).thenReturn(
                Map.of("answer", "[[1,\"Routing selects paths\"]]\nNew"));
        service.ask(request, stream);
        verify(messages).replaceAnswer(eq(9), eq(2), eq("New"), any());
        verify(messages, never()).save(any(), any(), any(), any());
        verify(cache, never()).find(any());
        stream.cancel();
        assertThrows(java.util.concurrent.CancellationException.class, () -> service.ask(request, stream));
        verify(messages, times(1)).replaceAnswer(any(), any(), any(), any());
    }

    @Test void onlyRecentCompletePairsInChronologicalOrder() {
        var rows = new ArrayList<ChatMessageDto>();
        rows.add(new ChatMessageDto(99, 1, "user", "stopped", null, null));
        for (int i = 6; i > 0; i--) {
            rows.add(new ChatMessageDto(i*2, 1, "assistant", "a".repeat(3000), null, null));
            rows.add(new ChatMessageDto(i*2-1, 1, "user", "q"+i, null, null));
        }
        var history = ChatService.memory(rows);
        assertEquals(5, history.size());
        assertEquals("q2", history.getFirst().get("user"));
        assertEquals("q6", history.getLast().get("user"));
        assertEquals(1500, history.getLast().get("assistant").length());
    }
}
