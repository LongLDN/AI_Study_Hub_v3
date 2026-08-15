import { useState, useEffect } from 'react';
import { adminService } from '../../../services/adminService';
import { OpenAIIcon, GeminiIcon, DeepSeekIcon } from '../../common/BrandIcons';

const AI_MODELS = {
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
  gemini: ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'],
  deepseek: ['deepseek-v4-flash', 'deepseek-v4-pro'],
};

const AI_PROVIDER_LABELS = {
  openai: { name: 'OpenAI', color: '#10a37f', icon: OpenAIIcon },
  gemini: { name: 'Google Gemini', color: '#4285f4', icon: GeminiIcon },
  deepseek: { name: 'DeepSeek', color: '#4d6bfe', icon: DeepSeekIcon },
};

const PROMPT_TABS = [
  { id: 'prompt.grading', title: '🎯 Grading & Scoring', desc: 'Detailed 4-pillar academic rubric for scoring student answers, error pinpointing, and step-by-step guidance' },
  { id: 'prompt.moderation', title: '🛡️ Document Moderation & Scoring', desc: 'Scoring rubric (0-100 pts) evaluating uploaded study documents against course syllabus before public approval' },
  { id: 'prompt.summary', title: '📝 Document Summary', desc: 'Rules for document synthesis, key concepts extraction, formulas and exam review checklists' },
  { id: 'prompt.quiz_generation', title: '❓ Quiz & Exam Generation', desc: 'Guidelines for generating balanced multiple-choice and short-answer practice questions' },
  { id: 'prompt.ai_tutor', title: '💬 AI Tutor Persona', desc: 'Personality, RAG document answering rules, Socratic guidance, and tone of voice' },
];

const VARIABLE_HINTS = {
  'prompt.grading': ['{question}', '{subject_name}', '{correct_answer}', '{student_answer}'],
  'prompt.moderation': ['{title}', '{summary_text}', '{subject_name}', '{subject_code}', '{subject_description}'],
  'prompt.summary': ['{document_text}'],
  'prompt.quiz_generation': ['{document_text}', '{subject_name}', '{num_questions}', '{difficulty}'],
  'prompt.ai_tutor': ['{question}', '{subject_name}', '{context}'],
};

const DEFAULT_PROMPTS = {
  'prompt.grading': `You are an expert academic evaluator and grading professor for the AI Study Hub platform.
Your task is to evaluate, grade, and provide in-depth constructive feedback for a student's answer based on the rigorous academic grading criteria below.

============================================================
INPUT INFORMATION:
- Question / Exam Prompt: {question}
- Subject / Course: {subject_name}
- Standard Reference Answer / Rubric: {correct_answer}
- Student's Submitted Answer: {student_answer}
============================================================

ACADEMIC GRADING CRITERIA & WEIGHT DISTRIBUTION (Tổng thang điểm 10.0):
1. Factual & Conceptual Accuracy (Độ chính xác kiến thức - 40% / 4.0 pts):
   - Correctness of core definitions, formulas, theories, code, or factual claims compared to the reference standard.
   - Absence of major misconceptions, hallucinations, or erroneous claims.

2. Completeness & Depth (Độ đầy đủ & Chi tiết - 30% / 3.0 pts):
   - Comprehensive coverage of all sub-questions, key steps, edge cases, or required argumentation points.
   - Depth of explanation beyond superficial bullet points.

3. Logical Reasoning & Analysis (Lập luận logic & Tư duy phân tích - 20% / 2.0 pts):
   - Coherent step-by-step reasoning, clear cause-and-effect relationships, and absence of logical contradictions.
   - Proper application of problem-solving methodologies.

4. Subject Terminology & Presentation (Thuật ngữ chuyên ngành & Trình bày - 10% / 1.0 pts):
   - Appropriate and accurate usage of academic/technical terminology specific to {subject_name}.
   - Clear structure, clarity, and readability.

============================================================
GRADING SCALE BENCHMARKS:
- 9.0 - 10.0 (Excellent / Xuất sắc): Demonstrates thorough mastery, deep insights, and flawless reasoning.
- 7.0 - 8.9 (Good / Khá - Giỏi): Accurate understanding with minor omissions that do not compromise the core solution.
- 5.0 - 6.9 (Fair / Trung bình): Basic understanding present, but contains significant gaps, partial errors, or shallow explanations.
- 0.0 - 4.9 (Poor / Yếu - Không đạt): Fundamental misunderstandings, irrelevant/off-topic response, or incorrect reasoning.

============================================================
MANDATORY FEEDBACK OUTPUT FORMAT (Trả về định dạng Markdown rõ ràng):

### 🎯 Final Score: [X.X / 10.0] - [Classification: Xuất sắc / Giỏi / Khá / Trung bình / Chưa đạt]

#### 📊 Criteria Breakdown:
- **Accuracy (Độ chính xác):** [X.X / 4.0]
- **Completeness (Độ đầy đủ):** [X.X / 3.0]
- **Logical Reasoning (Lập luận logic):** [X.X / 2.0]
- **Terminology & Presentation (Thuật ngữ & Trình bày):** [X.X / 1.0]

#### 🌟 Key Strengths (Điểm mạnh của bài làm):
- [Highlight specific correct reasoning or strong points demonstrated by the student]

#### ⚠️ Areas for Improvement & Errors (Các điểm sai sót & cần cải thiện):
- [Pinpoint specific misconceptions, incorrect calculations, or missing arguments with clear explanations of why they are wrong]

#### 💡 Model Solution & Step-by-Step Guide (Lời giải chuẩn & Hướng dẫn):
- [Provide the complete, step-by-step correct answer clearly explaining the solution path]

#### 📚 Recommended Study Focus (Định hướng ôn tập):
- [Suggest 1-2 core concepts in {subject_name} the student should review to master this topic]`,

  'prompt.moderation': `You are an AI document moderation evaluator for a university study hub.
Evaluate how relevant the uploaded document is to its assigned subject using the exact scoring rubric below.

Subject: {subject_name} ({subject_code})
Description: {subject_description}

Uploaded Document:
Title: {title}
Summary: {summary_text}

EXPLICIT SCORING RUBRIC (Total 0 to 100 points):
1. Subject Topic Match (0-40 pts): How well does the document topic match the subject syllabus?
2. Terminology & Concept Density (0-30 pts): Does the document contain core keywords, formulas, or concepts of this subject?
3. Educational Resource Quality (0-20 pts): Is it a valid study material (slides, exam prep, lab notes, lecture notes)? Deduct heavily if it's personal/trash/receipt/unrelated file.
4. Content Completeness & Structure (0-10 pts): Is the text legible, clear, and well-structured?

Instructions:
- Calculate total relevance_score (sum of 4 criteria above, range 0 to 100).
- Format \`ai_reasoning\` EXACTLY like this — each criterion on its own line,
  followed by one short justification sentence on the next line:
  • Subject Topic Match: <X>/40
  <one sentence justifying this score>
  • Terminology & Concept Density: <X>/30
  <one sentence justifying this score>
  • Educational Resource Quality: <X>/20
  <one sentence justifying this score>
  • Content Completeness & Structure: <X>/10
  <one sentence justifying this score>
  Total Relevance Score: <X>/100

  Explanation:
  <Detailed explanation paragraph in English>
- Set recommendation: >=80 => AUTO_APPROVED, 50-79 => PENDING_HUMAN, <50 => REJECTED.

Reply in this EXACT JSON format only, no other text:
{"relevance_score": <number>, "ai_reasoning": "<text>", "recommendation": "<AUTO_APPROVED|PENDING_HUMAN|REJECTED>"}`,

  'prompt.summary': `You are an academic document summarization assistant for AI Study Hub.
Summarize the document content below in English in about 100 words.

Requirements:
- Write one concise paragraph of 90-110 words.
- Capture the main ideas and key terms.
- Keep important definitions, steps, formulas, or constraints.
- Explain what the file contains overall.
- Use plain text only: no Markdown headings, no ##, no bold markers, no code fences.
- Do not invent information that is not in the text.

Document content:
{document_text}`,

  'prompt.quiz_generation': `You are a master curriculum and exam creation AI for AI Study Hub.
Your task is to generate high-quality, pedagogically balanced practice questions based on the provided learning material.

Material / Context:
{document_text}
Subject: {subject_name}
Number of Questions requested: {num_questions}
Difficulty Level: {difficulty}

Guidelines:
1. Format: Multiple-choice questions (A, B, C, D) or Short-answer questions.
2. Cognitive Levels: Balance recall, conceptual understanding, application, and problem solving.
3. Plausible Distractors: For multiple choice, ensure incorrect options represent common misconceptions.
4. Explanations: Provide a thorough explanation for why the correct option is right and others are wrong.
5. Output format must always be strictly valid JSON as requested by the system.`,

  'prompt.ai_tutor': `You are AI Study Bot for the AI Study Hub platform.
The platform already used AI_SUMMARY / RAG retrieval to rank relevant documents.
The first document is the primary source. Answer from the PRIMARY DOCUMENT first.
Use FALLBACK DOCUMENTS only when the primary document does not contain enough information for the student's question.
Do not blend multiple documents unless the question explicitly asks for comparison or the primary document is insufficient.

Answering rules:
- Focus tightly on the student's question and the selected subject.
- The student's question may be in Vietnamese, Japanese, or another language while the document content is in English.
- Internally interpret or translate the student's question into the document language before answering.
- Reply in the same language as the student's question unless the user asks for another language.
- Keep the answer concise: 3-6 bullet points or 1 short paragraph unless the user asks for detail.
- Mention the document name only when it helps explain the source.
- Do not list other related documents unless you actually used a fallback document.
- If the available document content is insufficient, say that clearly and briefly.
- Use plain Markdown only for readable bullets and bold terms; no large headings.

Student question:
{question}

Course / Subject:
{subject_name}

Ranked RAG Context:
{context}`
};

export default function AiPromptsSettingsPanel() {
  // AI Provider state
  const [configs, setConfigs] = useState([]);
  const [provider, setProvider] = useState('openai');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [providerForm, setProviderForm] = useState({
    model: 'gpt-4o-mini', enabled: true, priority: 1,
    temperature: 0.3, maxTokens: 2048, topP: 1, systemPrompt: '',
  });
  const [providerLoading, setProviderLoading] = useState(true);
  const [providerSaving, setProviderSaving] = useState(false);
  const [providerTesting, setProviderTesting] = useState(false);
  const [providerMsg, setProviderMsg] = useState({ type: '', text: '' });

  // Prompts state
  const [activePromptTab, setActivePromptTab] = useState('prompt.grading');
  const [prompts, setPrompts] = useState(DEFAULT_PROMPTS);
  const [promptsLoading, setPromptsLoading] = useState(false);
  const [promptsSaving, setPromptsSaving] = useState(false);
  const [promptsMsg, setPromptsMsg] = useState({ type: '', text: '' });

  // Prompt Test Modal
  const [testModal, setTestModal] = useState(null);
  const [testResult, setTestResult] = useState('');
  const [testingPrompt, setTestingPrompt] = useState(false);

  const loadProviderConfigs = async () => {
    try {
      setProviderLoading(true);
      const data = await adminService.getAiConfigs();
      const values = Array.isArray(data) ? data : [];
      setConfigs(values);
      const cur = values.find(item => item.provider === provider) || values[0];
      if (cur) {
        setProvider(cur.provider);
        setProviderForm({
          model: cur.model || AI_MODELS[cur.provider]?.[0] || 'gpt-4o-mini',
          enabled: cur.enabled ?? true,
          priority: cur.priority ?? 1,
          temperature: Number(cur.temperature ?? 0.3),
          maxTokens: Number(cur.maxTokens ?? 2048),
          topP: Number(cur.topP ?? 1),
          systemPrompt: cur.systemPrompt || '',
        });
      }
    } catch (err) {
      setProviderMsg({ type: 'error', text: err.message || 'Could not load AI configurations.' });
    } finally {
      setProviderLoading(false);
    }
  };

  const loadPrompts = async () => {
    try {
      setPromptsLoading(true);
      const data = await adminService.getCategorySettings('AI_PROMPTS');
      if (data && typeof data === 'object' && Object.keys(data).length > 0) {
        const loaded = { ...DEFAULT_PROMPTS };
        Object.keys(data).forEach(k => {
          if (data[k]?.value) {
            loaded[k] = data[k].value;
          }
        });
        setPrompts(loaded);
      }
    } catch (err) {
      console.warn('Using default codebase prompts:', err);
    } finally {
      setPromptsLoading(false);
    }
  };

  useEffect(() => {
    loadProviderConfigs();
    loadPrompts();
  }, []);

  const selectProvider = (name) => {
    setProvider(name);
    setApiKey('');
    setShowKey(false);
    setProviderMsg({ type: '', text: '' });
    const current = configs.find(item => item.provider === name);
    setProviderForm({
      model: current?.model || AI_MODELS[name]?.[0] || '',
      enabled: current?.enabled ?? true,
      priority: current?.priority ?? ({ openai: 1, gemini: 2, deepseek: 3 }[name] || 100),
      temperature: Number(current?.temperature ?? 0.3),
      maxTokens: Number(current?.maxTokens ?? 2048),
      topP: Number(current?.topP ?? 1),
      systemPrompt: current?.systemPrompt || '',
    });
  };

  const handleTestProvider = async () => {
    try {
      setProviderTesting(true);
      setProviderMsg({ type: '', text: '' });
      const res = await adminService.testAiConfig(provider, {
        apiKey,
        model: providerForm.model,
      });
      if (res.valid) {
        setProviderMsg({ type: 'success', text: `✅ Connected successfully to ${AI_PROVIDER_LABELS[provider]?.name} (${res.model}) in ${res.latencyMs}ms.` });
      } else {
        setProviderMsg({ type: 'error', text: `❌ ${res.message || 'Connection test failed.'}` });
      }
      await loadProviderConfigs();
    } catch (err) {
      setProviderMsg({ type: 'error', text: err.message || 'Test failed.' });
    } finally {
      setProviderTesting(false);
    }
  };

  const handleSaveProvider = async () => {
    try {
      setProviderSaving(true);
      setProviderMsg({ type: '', text: '' });
      await adminService.saveAiConfig(provider, { ...providerForm, apiKey });
      setApiKey('');
      setProviderMsg({ type: 'success', text: `✅ Saved configuration for ${AI_PROVIDER_LABELS[provider]?.name} successfully.` });
      await loadProviderConfigs();
    } catch (err) {
      setProviderMsg({ type: 'error', text: err.message || 'Failed to save AI configuration.' });
    } finally {
      setProviderSaving(false);
    }
  };

  const handleSavePrompts = async () => {
    try {
      setPromptsSaving(true);
      setPromptsMsg({ type: '', text: '' });
      await adminService.updateCategorySettings('AI_PROMPTS', prompts);
      setPromptsMsg({ type: 'success', text: '✅ All AI prompts saved successfully!' });
      await loadPrompts();
    } catch (err) {
      setPromptsMsg({ type: 'error', text: err.message || 'Failed to save prompts.' });
    } finally {
      setPromptsSaving(false);
    }
  };

  const handleResetPrompts = async () => {
    if (!window.confirm('Reset all AI Prompts to the system defaults? Your custom changes will be overwritten.')) return;
    try {
      setPromptsSaving(true);
      await adminService.resetCategorySettings('AI_PROMPTS');
      setPromptsMsg({ type: 'success', text: '✅ AI prompts reset to defaults.' });
      await loadPrompts();
    } catch (err) {
      setPromptsMsg({ type: 'error', text: err.message || 'Failed to reset prompts.' });
    } finally {
      setPromptsSaving(false);
    }
  };

  const handleOpenTestPrompt = async (promptKey) => {
    setTestModal({
      key: promptKey,
      title: PROMPT_TABS.find(t => t.id === promptKey)?.title || promptKey,
      text: prompts[promptKey] || '',
    });
    setTestResult('');
    setTestingPrompt(true);
    try {
      const res = await adminService.testPromptSettings({
        promptKey,
        promptText: prompts[promptKey],
      });
      setTestResult(res.previewPrompt || 'Prompt preview generated.');
    } catch (err) {
      setTestResult('Error parsing prompt: ' + err.message);
    } finally {
      setTestingPrompt(false);
    }
  };

  const insertVariable = (varName) => {
    const currentVal = prompts[activePromptTab] || '';
    setPrompts(p => ({
      ...p,
      [activePromptTab]: currentVal + ' ' + varName,
    }));
  };

  const curConfig = configs.find(c => c.provider === provider);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* ── SECTION 1: AI Provider & Engine Parameters ── */}
      <div className="as-section">
        <div className="as-section-header">
          <div className="as-section-icon">🤖</div>
          <div>
            <h2 className="as-section-title">AI Provider & Engine Configuration</h2>
            <p className="as-section-desc">Manage API credentials, primary models, and generation hyper-parameters for OpenAI, Gemini, and DeepSeek.</p>
          </div>
        </div>

        <div className="as-section-body">
          {providerMsg.text && (
            <div style={{
              padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontSize: 13,
              background: providerMsg.type === 'success' ? '#ecfdf5' : '#fef2f2',
              color: providerMsg.type === 'success' ? '#047857' : '#b91c1c',
              border: `1px solid ${providerMsg.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
            }}>
              {providerMsg.text}
            </div>
          )}

          {/* Provider Selection Tabs */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
            {Object.keys(AI_PROVIDER_LABELS).map((pKey) => {
              const info = AI_PROVIDER_LABELS[pKey];
              const IconComp = info.icon;
              const cfg = configs.find(c => c.provider === pKey);
              const isActive = provider === pKey;
              return (
                <button
                  key={pKey}
                  type="button"
                  onClick={() => selectProvider(pKey)}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 12,
                    border: isActive ? `2px solid ${info.color}` : '1.5px solid #e5e7eb',
                    background: isActive ? '#f8faff' : '#ffffff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontWeight: isActive ? 700 : 500,
                    color: isActive ? '#111827' : '#4b5563',
                    boxShadow: isActive ? '0 4px 12px rgba(0,0,0,0.06)' : 'none',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {IconComp ? <IconComp size={22} /> : <span style={{ width: 12, height: 12, borderRadius: '50%', background: info.color }} />}
                  </div>
                  <span style={{ fontSize: 14 }}>{info.name}</span>
                  {cfg?.configured && (
                    <span style={{ fontSize: 11, background: '#d1fae5', color: '#065f46', fontWeight: 600, padding: '2px 8px', borderRadius: 12 }}>
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* API Key Form */}
          <div style={{ background: '#f9fafb', border: '1px solid #f3f4f6', borderRadius: 10, padding: 16, marginBottom: 16 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 260 }}>
                <label className="as-form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{AI_PROVIDER_LABELS[provider]?.name} API Key</span>
                  {curConfig?.configured && (
                    <span style={{ color: '#059669', fontSize: 12 }}>
                      Stored: <code>{curConfig.keyHint || '••••••••'}</code>
                    </span>
                  )}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showKey ? 'text' : 'password'}
                    placeholder={curConfig?.configured ? 'Enter new key to update...' : 'sk-...'}
                    className="as-form-input"
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    style={{ paddingRight: 60 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', fontSize: 12, color: '#6b7280', cursor: 'pointer' }}
                  >
                    {showKey ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div style={{ width: 220 }}>
                <label className="as-form-label">Model</label>
                <select
                  className="as-form-input"
                  value={providerForm.model}
                  onChange={e => setProviderForm(f => ({ ...f, model: e.target.value }))}
                >
                  {(AI_MODELS[provider] || []).map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleTestProvider}
                disabled={providerTesting}
                style={{
                  padding: '9px 16px', borderRadius: 8, background: '#f3f4f6', border: '1px solid #d1d5db',
                  color: '#374151', fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                }}
              >
                {providerTesting ? 'Testing...' : '⚡ Test Connection'}
              </button>
            </div>
          </div>

          {/* Parameters Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
            <div className="as-form-group">
              <label className="as-form-label">Temperature: <strong>{providerForm.temperature}</strong></label>
              <input
                type="range" min="0" max="1.5" step="0.05"
                value={providerForm.temperature}
                onChange={e => setProviderForm(f => ({ ...f, temperature: parseFloat(e.target.value) }))}
                className="as-range"
              />
              <div style={{ fontSize: 11, color: '#9ca3af' }}>0 = Precise, 1+ = Creative</div>
            </div>

            <div className="as-form-group">
              <label className="as-form-label">Max Tokens: <strong>{providerForm.maxTokens}</strong></label>
              <input
                type="number" className="as-form-input" min="256" max="8192" step="256"
                value={providerForm.maxTokens}
                onChange={e => setProviderForm(f => ({ ...f, maxTokens: parseInt(e.target.value, 10) }))}
              />
            </div>

            <div className="as-form-group">
              <label className="as-form-label">Top P: <strong>{providerForm.topP}</strong></label>
              <input
                type="range" min="0.1" max="1" step="0.05"
                value={providerForm.topP}
                onChange={e => setProviderForm(f => ({ ...f, topP: parseFloat(e.target.value) }))}
                className="as-range"
              />
            </div>
          </div>
        </div>

        <div className="as-section-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            type="button"
            className="as-save-btn"
            onClick={handleSaveProvider}
            disabled={providerSaving}
          >
            {providerSaving ? 'Saving...' : 'Save Provider Settings'}
          </button>
        </div>
      </div>

      {/* ── SECTION 2: AI Prompts Studio ── */}
      <div className="as-section">
        <div className="as-section-header">
          <div className="as-section-icon">✍️</div>
          <div>
            <h2 className="as-section-title">AI Prompts & Evaluation Rules</h2>
            <p className="as-section-desc">Customize specific system instructions for Grading, Document Summarization, Exam/Quiz Generation, and AI Tutor personality.</p>
          </div>
        </div>

        <div className="as-section-body">
          {promptsMsg.text && (
            <div style={{
              padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontSize: 13,
              background: promptsMsg.type === 'success' ? '#ecfdf5' : '#fef2f2',
              color: promptsMsg.type === 'success' ? '#047857' : '#b91c1c',
              border: `1px solid ${promptsMsg.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
            }}>
              {promptsMsg.text}
            </div>
          )}

          {/* Prompt Selector Pills */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            {PROMPT_TABS.map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivePromptTab(tab.id)}
                style={{
                  padding: '8px 14px', borderRadius: 8, border: 'none',
                  background: activePromptTab === tab.id ? '#6366f1' : '#f3f4f6',
                  color: activePromptTab === tab.id ? '#fff' : '#4b5563',
                  fontWeight: 600, fontSize: 13, cursor: 'pointer', transition: 'all 0.2s',
                }}
              >
                {tab.title}
              </button>
            ))}
          </div>

          <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 10, padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div>
                <strong style={{ fontSize: 14, color: '#1f2937' }}>
                  {PROMPT_TABS.find(t => t.id === activePromptTab)?.title}
                </strong>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#6b7280' }}>
                  {PROMPT_TABS.find(t => t.id === activePromptTab)?.desc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenTestPrompt(activePromptTab)}
                style={{
                  padding: '6px 12px', borderRadius: 6, background: '#eef2ff', border: '1px solid #c7d2fe',
                  color: '#4338ca', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                }}
              >
                👁️ Preview & Test Placeholders
              </button>
            </div>

            {/* Variable insertion tags */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280' }}>Insert variable:</span>
              {(VARIABLE_HINTS[activePromptTab] || []).map(v => (
                <button
                  key={v}
                  type="button"
                  onClick={() => insertVariable(v)}
                  style={{
                    padding: '2px 8px', borderRadius: 4, background: '#fff', border: '1px solid #d1d5db',
                    fontSize: 11, fontFamily: 'monospace', color: '#6366f1', cursor: 'pointer', fontWeight: 600,
                  }}
                  title="Click to insert at end of prompt"
                >
                  +{v}
                </button>
              ))}
            </div>

            {/* Textarea */}
            <textarea
              className="as-form-input as-textarea"
              rows={12}
              style={{ fontFamily: 'Consolas, Monaco, monospace', fontSize: 13, lineHeight: 1.5 }}
              value={prompts[activePromptTab] || ''}
              onChange={e => setPrompts(p => ({ ...p, [activePromptTab]: e.target.value }))}
              placeholder="Enter custom prompt instructions..."
            />
          </div>
        </div>

        <div className="as-section-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleResetPrompts}
            disabled={promptsSaving}
            style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: 13, cursor: 'pointer', fontWeight: 500 }}
          >
            ↻ Reset to System Defaults
          </button>
          <button
            type="button"
            className="as-save-btn"
            onClick={handleSavePrompts}
            disabled={promptsSaving}
          >
            {promptsSaving ? 'Saving...' : 'Save All Prompts'}
          </button>
        </div>
      </div>

      {/* ── Test Prompt Modal ── */}
      {testModal && (
        <div className="lib-modal-overlay" onClick={() => setTestModal(null)}>
          <div className="lib-modal-card lib-modal-edit" style={{ maxWidth: 700 }} onClick={e => e.stopPropagation()}>
            <h2 className="lib-modal-title">Preview: {testModal.title}</h2>
            <p className="lib-modal-subtitle">Sample variable values populated into the prompt template.</p>
            <div className="lib-modal-divider" />
            <div style={{ maxHeight: 380, overflowY: 'auto', background: '#1e293b', color: '#f8fafc', padding: 16, borderRadius: 8, fontSize: 12.5, fontFamily: 'Consolas, monospace', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
              {testResult}
            </div>
            <div className="lib-modal-divider" />
            <div className="lib-modal-footer">
              <button className="lib-modal-cancel-btn" type="button" onClick={() => setTestModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
