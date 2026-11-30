// Shows whether a result came from the AI model or the rule-based fallback, and why.
export function AiNotice({ ai }) {
  if (!ai || ai.source !== 'fallback' || !ai.message) return null;
  return (
    <div className="inline-warning ai-notice" role="status">
      ⓘ &nbsp;{ai.message}
    </div>
  );
}
export function AiBadge({ source }) {
  if (source === 'ai') return <span className="ai-badge">✦ AI</span>;
  if (source === 'fallback') return <span className="ai-badge basic">Basic</span>;
  return null;
}
