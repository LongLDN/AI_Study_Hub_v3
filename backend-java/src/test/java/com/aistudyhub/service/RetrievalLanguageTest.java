package com.aistudyhub.service;

import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class RetrievalLanguageTest {
    private final SubjectCatalog.Course networks = new SubjectCatalog.Course(1, "NWC203c", "Computer Networking (CCNA)");
    private final SubjectCatalog.Course design = new SubjectCatalog.Course(2, "ART410", "Visual Design Principles");
    private final List<SubjectCatalog.Course> courses = List.of(networks, design);

    @Test void resolvesNewCatalogEntriesWithoutMapping() {
        for (String q : List.of("ôn tập nwc", "nwc203c", "CCNA là gì?"))
            assertEquals(List.of(networks), SubjectCatalog.match(q, courses));
        for (String q : List.of("ART", "VDP", "visual design principles", "art410"))
            assertEquals(List.of(design), SubjectCatalog.match(q, courses));
        assertTrue(SubjectCatalog.match("THIS quiz is HARD", courses).isEmpty());
        assertEquals(List.of(design), SubjectCatalog.match("ART410 CCNA", courses));
    }

    @Test void inventoryNeverInfersACourseFromAnUnrelatedSearchHit() {
        var hits = List.of(new com.aistudyhub.model.SummaryHit(8, "example", null, 7, "ART410",
                "Design", null, null, null, null, 1.0));
        assertTrue(ChatService.referencedSubjects(List.of(), hits).isEmpty());
        assertTrue(ChatService.referencedSubjects(List.of(9), hits).isEmpty());
        assertEquals(List.of(7), ChatService.referencedSubjects(List.of(8), hits));
    }

    @Test void ambiguityDoesNotChooseAnArbitrarySubject() {
        var other = new SubjectCatalog.Course(3, "NEW204", "Virtual Design Practices");
        assertTrue(SubjectCatalog.match("VDP", List.of(design, other)).isEmpty());
        assertEquals(List.of(other), SubjectCatalog.match("NEW204", List.of(design, other)));
        assertTrue(SubjectCatalog.match("cartoon", courses).isEmpty());
    }

    @Test void termsAreWeightedByTheirCorpusInsteadOfTheirLanguage() {
        var docs = List.of(new LexicalSearch.Text("", "material practice"),
                new LexicalSearch.Text("", "material lecture"), new LexicalSearch.Text("", "material slides"));
        var scores = LexicalSearch.score("material practice", docs);
        assertTrue(scores[0] > scores[1] * 3);
        assertEquals(scores[1], scores[2]);
        assertTrue(LexicalSearch.score("practice", docs)[0] > 0);
        assertEquals(0, LexicalSearch.score("missing", docs)[0]);
    }

    @Test void toleratesMissingAccentsAndKeepsShortTechnicalTerms() {
        var docs = List.of(new LexicalSearch.Text(null, "đồ thị"), new LexicalSearch.Text(null, "AI"),
                new LexicalSearch.Text("AI", null));
        assertTrue(LexicalSearch.score("do thi", docs)[0] > 0);
        double[] scores = LexicalSearch.score("AI", docs);
        assertTrue(scores[2] > scores[1] && scores[1] > 0);
        assertEquals(0, LexicalSearch.score("  ", docs)[0]);
        assertEquals(0, LexicalSearch.score("AI", List.of()).length);
    }
}
