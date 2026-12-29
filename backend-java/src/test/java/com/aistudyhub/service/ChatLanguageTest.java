package com.aistudyhub.service;

import com.aistudyhub.model.SummaryHit;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ChatLanguageTest {
    private final SummaryHit hit = new SummaryHit(1, "Networks", null, 2, "NWC", "Networks",
            "Routing", null, null, null, 1.0);

    @Test
    void weakMatchesUseEnglishEvenWithASelectedDocument() {
        assertTrue(ChatService.needsEnglishQuery("Định tuyến là gì?", List.of(hit.withScore(0.1))));
        assertTrue(ChatService.needsEnglishQuery("Como funciona el enrutamiento?", List.of()));
        assertFalse(ChatService.needsEnglishQuery("Explain routing", List.of(hit)));
    }

    @Test
    void aMatchingCourseCodeDoesNotHideAnotherScript() {
        for (String text : List.of("التوجيه", "経路制御", "маршрутизация", "เส้นทาง", "라우팅")) {
            assertTrue(ChatService.needsEnglishQuery("NWC " + text, List.of(hit)));
        }
    }

    @Test
    void preservesLanguageRequestAndFallsBackToOriginal() {
        String original = "Giải thích định tuyến bằng tiếng Nhật. {context}";
        String question = ChatService.tutorQuestion(original, "network routing");
        assertTrue(question.contains("network routing"));
        assertTrue(question.endsWith(original));
        assertEquals(original, ChatService.tutorQuestion(original, null));
        assertEquals(original, ChatService.tutorQuestion(original, ""));
        assertEquals(original, ChatService.tutorQuestion(original, original));
    }
}
