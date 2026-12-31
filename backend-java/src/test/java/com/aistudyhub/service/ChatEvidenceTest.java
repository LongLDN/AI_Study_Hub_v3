package com.aistudyhub.service;

import com.aistudyhub.dto.response.SourceDocumentResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayOutputStream;
import java.util.List;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import static org.junit.jupiter.api.Assertions.*;

class ChatEvidenceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final ChatEvidence evidence = new ChatEvidence(JSON, "Explain routing");

    @Test void pageNumbersComeFromPdfIncludingBlankPages() throws Exception {
        var bytes = new ByteArrayOutputStream();
        try (var pdf = new PDDocument()) {
            pdf.addPage(new PDPage());
            var page = new PDPage();
            pdf.addPage(page);
            try (var out = new PDPageContentStream(pdf, page)) {
                out.beginText();
                out.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                out.newLineAtOffset(40, 650);
                out.showText("Routing selects paths");
                out.endText();
            }
            pdf.save(bytes);
        }
        var pages = DocumentService.pdfPages(bytes.toByteArray());
        var match = pages.stream().filter(p -> p.text().contains("Routing")).findFirst().orElseThrow();
        assertEquals(2, match.number());
        evidence.register(source(), match.number(), match.text());
        var answer = evidence.finish("[[1,\"Routing selects paths\"]]\nResult");
        assertEquals("Result", answer.text());
        var citation = answer.sources().getFirst();
        assertEquals(2, citation.page());
        assertEquals("Routing selects paths", citation.quote());
        assertEquals(citation, JSON.readValue(JSON.writeValueAsBytes(citation), SourceDocumentResponse.class));
    }

    private SourceDocumentResponse source() {
        return new SourceDocumentResponse(7, "notes.pdf", null, 1, "NWC", "Networks", 1.0, "", "OK", null, true);
    }

    @Test void fabricatedOrMissingEvidenceCannotStream() throws Exception {
        evidence.register(source(), 8, "Routing selects paths");
        for (String header : List.of("[]", "invalid", "[[9,\"Routing selects paths\"]]",
                "[[1,\"An invented quotation\"]]")) {
            var response = new MockHttpServletResponse();
            var stream = new ChatStream(response, JSON);
            stream.requireEvidence(evidence);
            stream.delta(header + "\nUnsupported");
            stream.delta(" answer");
            assertEquals("", response.getContentAsString());
            assertTrue(evidence.finish(header + "\nUnsupported").sources().isEmpty());
        }
        var response = new MockHttpServletResponse();
        var stream = new ChatStream(response, JSON);
        stream.requireEvidence(evidence);
        stream.delta("[[1,\"Routing ");
        stream.delta("selects paths\"]]\nVisible");
        assertEquals("Visible", JSON.readTree(response.getContentAsString()).get("delta").asText());
    }

    @Test void multilingualConceptsAndCorpusAssociations() {
        var gateway = org.mockito.Mockito.mock(AiGateway.class);
        var texts = List.of("Method overriding in Java", "Networking");
        org.mockito.Mockito.when(gateway.localSimilarities(org.mockito.Mockito.anyString(),
                org.mockito.Mockito.eq(texts), org.mockito.Mockito.anyLong())).thenReturn(new double[]{0.84, 0.72});
        var scores = new LocalSemanticSearch(gateway, "Đa hình trong Java").rank(texts);
        assertTrue(scores[0] > scores[1]);
        var related = LocalSemanticSearch.distributionalScores("subnet", List.of("subnet ipv4 prefix", "ipv4 prefix", "SQL", "HTTP"));
        assertTrue(related[1] > related[2]);
    }

    @Test void contextOnlyForSingleSubjectAndFallbackOnEncoderFailure() {
        var java = new com.aistudyhub.model.SummaryHit(1, "a", null, 1, null, "Java",
                null, null, null, null, 0.0);
        var design = new com.aistudyhub.model.SummaryHit(2, "b", null, 2, null, "Design",
                null, null, null, null, 0.0);
        assertEquals("Đa hình (Java)", ChatService.retrievalQuestion("Đa hình", List.of(java)));
        assertEquals("Đa hình", ChatService.retrievalQuestion("Đa hình", List.of(java, design)));
        var gateway = org.mockito.Mockito.mock(AiGateway.class);
        org.mockito.Mockito.when(gateway.localSimilarities(org.mockito.Mockito.anyString(),
                org.mockito.Mockito.anyList(), org.mockito.Mockito.anyLong())).thenThrow(new IllegalStateException());
        var search = new LocalSemanticSearch(gateway, "subnet");
        var texts = List.of("subnet ipv4 prefix", "ipv4 prefix", "SQL", "HTTP");
        assertArrayEquals(LocalSemanticSearch.distributionalScores("subnet", texts), search.rank(texts));
        search.rank(texts);
        org.mockito.Mockito.verify(gateway, org.mockito.Mockito.times(1)).localSimilarities(
                org.mockito.Mockito.anyString(), org.mockito.Mockito.anyList(), org.mockito.Mockito.anyLong());
    }
}
