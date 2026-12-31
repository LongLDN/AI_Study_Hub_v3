package com.aistudyhub.service;

import com.aistudyhub.dto.request.ChatAskRequest;
import com.aistudyhub.entity.Document;
import com.aistudyhub.entity.DocumentShare;
import com.aistudyhub.exception.ResourceNotFoundException;
import com.aistudyhub.repository.DocumentRepository;
import com.aistudyhub.repository.DocumentShareRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TutorDocumentTest {
    @Mock DocumentRepository documents;
    @Mock DocumentShareRepository shares;
    @InjectMocks DocumentService service;

    @Test
    void tutorAcceptsOwnPublicOrActivelySharedFilesAndRechecksRevocation() {
        Document file = new Document();
        file.setDocumentId(8);
        file.setUserId(20);
        file.setVisibilityStatus("PRIVATE");
        when(documents.findById(8)).thenReturn(Optional.of(file));
        service.requireTutorDocument(8, 20);
        when(shares.findFirstByDocumentIdAndSharedToUserIdAndShareTypeAndStatus(8, 21, "USER", "ACTIVE"))
                .thenReturn(Optional.of(new DocumentShare())).thenReturn(Optional.empty());
        service.requireTutorDocument(8, 21);
        assertThrows(AccessDeniedException.class, () -> service.requireTutorDocument(8, 21));
        file.setVisibilityStatus("PENDING_REVIEW");
        assertThrows(AccessDeniedException.class, () -> service.requireTutorDocument(8, 21));
        file.setVisibilityStatus("PUBLIC");
        service.requireTutorDocument(8, 21);
        file.setDeletedAt(LocalDateTime.now());
        assertThrows(ResourceNotFoundException.class, () -> service.requireTutorDocument(8, 20));
    }

    @Test
    void multipleSubjectIdsTakePrecedenceOverLegacySingleSubject() {
        ChatAskRequest request = new ChatAskRequest();
        assertTrue(request.selectedSubjectIds().isEmpty());
        request.setSubjectId(3);
        assertEquals(List.of(3), request.selectedSubjectIds());
        request.setSubjectIds(List.of(3, 7));
        assertEquals(List.of(3, 7), request.selectedSubjectIds());
    }
}
