import re
from typing import Optional


def render_prompt(template: str | None, **values) -> str:
    if not template or not template.strip():
        raise ValueError("A saved prompt is required.")
    # A single pass keeps data from the document and user out of template expansion.
    return re.sub(r"\{([a-z_]+)\}", lambda m: str(values.get(m[1], m[0])), template).strip()


def build_study_answer_prompt(question: str, hits, custom_prompt: Optional[str] = None) -> str:
    context_blocks = []
    subject_name = "General"
    for index, hit in enumerate(hits):
        label = "PRIMARY DOCUMENT" if len(hits) == 1 else f"DOCUMENT {index + 1} OF {len(hits)}"
        if index == 0 and getattr(hit, "subject_name", None):
            subject_name = hit.subject_name
        context_blocks.append(
            f"{label}\n"
            f"Document: {hit.document_name}\n"
            f"Subject: {hit.subject_name or 'Unknown'}\n"
            f"Relevance score: {hit.score}\n"
            f"Document Content:\n{hit.summary_content}"
        )
    context = "\n\n---\n\n".join(context_blocks)

    return render_prompt(custom_prompt, question=question, context=context, subject_name=subject_name)


def build_document_summary_prompt(text: str, custom_prompt: Optional[str] = None) -> str:
    return render_prompt(custom_prompt, document_text=text, text=text)
