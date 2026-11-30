import { useCallback, useEffect, useRef, useState } from 'react';
// Voice answers use the browser's built-in speech recognition (Chrome, Edge, Safari).
// Other browsers fall back to typed answers; audio never leaves the browser.
export function useSpeechRecognition() {
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [recording, setRecording] = useState(false);
  const [mode, setMode] = useState('typed');
  const [error, setError] = useState('');
  const rec = useRef(null);
  const supported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const stop = useCallback(() => {
    if (rec.current) {
      try {
        rec.current.stop();
      } catch {}
      rec.current = null;
    }
    setRecording(false);
  }, []);
  const start = useCallback(() => {
    setError('');
    setTranscript('');
    setInterim('');
    if (!supported) {
      setMode('typed');
      setError('Voice input needs Chrome, Edge, or Safari. Type your answer below instead.');
      return;
    }
    const API = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new API();
    rec.current = r;
    r.lang = navigator.language || 'en-US';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let finalText = '',
        partial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const phrase = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += phrase + ' ';
        else partial += phrase;
      }
      if (finalText) setTranscript((previous) => `${previous} ${finalText}`.trim());
      setInterim(partial);
    };
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted')
        setError(`Speech recognition: ${e.error}. You can type your answer below.`);
    };
    r.onend = () => {
      setRecording(false);
      setInterim('');
      rec.current = null;
    };
    try {
      r.start();
      setMode('browser');
      setRecording(true);
    } catch {
      setError('Could not start your microphone. You can type your answer below.');
    }
  }, [supported]);
  useEffect(() => () => stop(), [stop]);
  return { transcript, setTranscript, interim, recording, mode, error, supported, start, stop };
}
