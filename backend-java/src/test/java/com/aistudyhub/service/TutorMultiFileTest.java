package com.aistudyhub.service;

import com.aistudyhub.dto.python.PythonChatAskRequest;
import com.aistudyhub.dto.request.ChatAskRequest;
import com.aistudyhub.dto.response.ChatSessionDto;
import com.aistudyhub.model.SummaryHit;
import com.aistudyhub.repository.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class TutorMultiFileTest {
    @Test
    void forwardsEverySelectedDocumentEvenWhenTopKIsOne() throws Exception {
        var sessions = mock(ChatSessionRepository.class);
        var messages = mock(ChatMessageRepository.class);
        var summaries = mock(AiSummaryRepository.class);
        var documents = mock(DocumentService.class);
        var gateway = mock(AiGateway.class);
        var route = mock(AiGateway.Route.class);
        var json = new ObjectMapper();
        var service = new ChatService(sessions, messages, summaries, mock(AiChatCacheRepository.class),
                mock(AiQueryTranslationCacheRepository.class), mock(AiUsageLogRepository.class),
                documents, gateway, json, null, mock(SystemConfigService.class));
        var ids = List.of(1, 2, 3, 4);
        var request = new ChatAskRequest();
        request.setUserId(20);
        request.setSessionId(9);
        request.setDocumentIds(ids);
        request.setSubjectIds(List.of(7));
        request.setMessage("Routing");
        request.setTopK(1);
        when(sessions.findById(9)).thenReturn(Optional.of(new ChatSessionDto(9, 20, 1, "Chat", null, null)));
        when(gateway.resolve("chat", null)).thenReturn(route);
        when(gateway.invoke(eq(route), any())).thenReturn(Map.of("answer",
                "[[1,\"Routing lesson 1\"],[2,\"Routing lesson 2\"],[3,\"Routing lesson 3\"],[4,\"Routing lesson 4\"]]\nResult"));
        when(summaries.findForChatContext(20, List.of(7), ids)).thenReturn(ids.stream().map(id ->
                new SummaryHit(id, "Routing " + id, null, 7, "NWC", "Networks", "Routing lesson " + id,
                        "COMPLETED", null, "PRIVATE", 1.0)).toList());
        var response = service.ask(request);
        assertEquals(4, response.sources().size());
        assertEquals("Result", response.answer());
        assertEquals("Routing lesson 4", response.sources().getLast().quote());
        var payload = ArgumentCaptor.forClass(PythonChatAskRequest.class);
        verify(gateway).invoke(eq(route), payload.capture());
        assertEquals(ids, payload.getValue().contextDocuments().stream().map(doc -> doc.documentId()).toList());
        var selection = ArgumentCaptor.forClass(String.class);
        verify(messages).save(eq(9), eq("user"), eq("Routing"), selection.capture());
        assertEquals(json.valueToTree(ids), json.readTree(selection.getValue()).get("documentIds"));
    }
}
