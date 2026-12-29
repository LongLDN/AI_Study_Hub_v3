const FEATURE_LABELS = { ai_tutor: 'AI Tutor', ocr: 'OCR', priority_support: 'Priority support' };

export function readPlanFeatures(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch {
      return raw.split('\n').map(line => line.trim()).filter(Boolean)
        .map(label => ({ label, included: true }));
    }
  }
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data)) {
    return data.map(item => typeof item === 'string' ? { label: item, included: true } : item)
      .filter(item => typeof item?.label === 'string');
  }
  // PostgreSQL seed plans use feature flags. The editor stores a list of labeled entries.
  return Object.entries(data)
    .filter(([, included]) => typeof included === 'boolean')
    .map(([key, included]) => ({
      label: Object.hasOwn(FEATURE_LABELS, key) ? FEATURE_LABELS[key] : key.replaceAll('_', ' '),
      included,
    }));
}
