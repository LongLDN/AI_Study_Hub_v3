package com.aistudyhub.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Tài liệu được dùng làm context để trả lời, hiển thị cho FE biết "trả lời dựa trên đâu". */
public record SourceDocumentResponse(
        @JsonProperty("document_id") Integer documentId,
        @JsonProperty("document_name") String documentName,
        String title,
        @JsonProperty("subject_id") Integer subjectId,
        @JsonProperty("subject_code") String subjectCode,
        @JsonProperty("subject_name") String subjectName,
        Double score,
        @JsonProperty("summary_preview") String summaryPreview,
        @JsonProperty("summary_status") String summaryStatus,
        @JsonProperty("summary_error") String summaryError,
        @JsonProperty("has_summary") Boolean hasSummary,
        Integer page,
        String quote
) {
    public SourceDocumentResponse(Integer documentId, String documentName, String title,
            Integer subjectId, String subjectCode, String subjectName, Double score, String summaryPreview,
            String summaryStatus, String summaryError, Boolean hasSummary) {
        this(documentId, documentName, title, subjectId, subjectCode, subjectName, score,
                summaryPreview, summaryStatus, summaryError, hasSummary, null, null);
    }

    public SourceDocumentResponse cited(Integer pageNumber, String text) {
        return new SourceDocumentResponse(documentId, documentName, title, subjectId, subjectCode,
                subjectName, score, text, summaryStatus, null, hasSummary, pageNumber, text);
    }
}
