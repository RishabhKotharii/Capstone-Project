import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
export function useSpeechRecognition() {
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [recording, setRecording] = useState(false);
  const [mode, setMode] = useState('typed');
  const [error, setError] = useState('');
  const rec = useRef(null);
  const recorder = useRef(null);
  const stream = useRef(null);
  const chunks = useRef([]);
  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const mediaSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';
  const supported = speechSupported || mediaSupported;
  const stop = useCallback(() => {
    if (rec.current) {
      try {
        rec.current.stop();
      } catch {}
      rec.current = null;
    }
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
    setRecording(false);
  }, []);
  const start = useCallback(async () => {
    setError('');
    setTranscript('');
    setInterim('');
    if (speechSupported) {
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
        if (finalText) setTranscript((previous) => `${previous}${finalText}`.trim());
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
      return;
    }
    if (mediaSupported) {
      try {
        stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
        chunks.current = [];
        const m = new MediaRecorder(stream.current);
        recorder.current = m;
        m.ondataavailable = (e) => {
          if (e.data.size) chunks.current.push(e.data);
        };
        m.onstop = async () => {
          stream.current?.getTracks().forEach((t) => t.stop());
          stream.current = null;
          const audio = new Blob(chunks.current, { type: m.mimeType || 'audio/webm' });
          if (!audio.size) return;
          const form = new FormData();
          form.append('audio', audio, `answer.${audio.type.includes('ogg') ? 'ogg' : 'webm'}`);
          try {
            const result = await api.post('/api/interview/transcribe', form);
            setTranscript(result.data.transcript || '');
            setMode('transcribed');
          } catch (e) {
            setMode('typed');
            setError(`${errorMessage(e)} Type your answer below.`);
          }
        };
        m.start();
        setMode('recording');
        setRecording(true);
      } catch {
        setError('Microphone permission was unavailable. You can type your answer below.');
        setMode('typed');
      }
      return;
    }
    setMode('typed');
    setError('Speech recognition is unavailable in this browser. Type your answer below.');
  }, [speechSupported, mediaSupported]);
  useEffect(
    () => () => {
      stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [stop],
  );
  return { transcript, setTranscript, interim, recording, mode, error, supported, start, stop };
}
