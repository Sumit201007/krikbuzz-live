'use client';

import React, { useEffect, useState } from 'react';
import { Bot, Send, Mic, MicOff, Volume2, Sparkles } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { useToast } from '@/hooks/useToast';

interface QaEntry {
  id: string;
  question: string;
  answer: string;
  provider: string;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'Who took the most wickets?',
  'What happened in the last over?',
  'Which batter is currently batting?',
  'What is the current match situation?',
];

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const { toast } = useToast();
  const [history, setHistory] = useState<QaEntry[]>([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    apiFetch<{ history: QaEntry[] }>(`/api/matches/${matchId}/ask/history`)
      .then((res) => setHistory(res.history))
      .catch(() => {});
  }, [matchId]);

  const ask = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setLoading(true);
    setQuestion('');
    try {
      const res = await apiFetch<{ answer: string; provider: string }>(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      setHistory((prev) => [
        ...prev,
        { id: String(Date.now()), question: trimmed, answer: res.answer, provider: res.provider },
      ]);
    } catch (err) {
      toast('Assistant error', (err as Error).message || 'Could not answer question', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVoice = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      toast('Voice unavailable', 'Your browser does not support Speech Recognition.', 'info');
      return;
    }
    const recognition = new Rec();
    recognition.lang = 'en-US';
    setListening(true);
    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setQuestion(transcript);
        void ask(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const speak = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="card-surface flex flex-col h-[520px] overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between bg-gradient-to-r from-navy-900 to-navy-800 text-white">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Bot className="h-4 w-4 text-cricket-400" />
          Ask the Match – AI Assistant
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-cricket-400">
          <Sparkles className="h-3 w-3" /> Friendly Cricket Buddy
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {history.length === 0 ? (
          <div className="space-y-4 py-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
              Ask any question about match <strong>{matchId}</strong>. Answers are strictly retrieved from stored match data.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => void ask(s)}
                  className="text-xs px-3 py-1.5 rounded-full border border-slate-200 dark:border-navy-700 hover:border-cricket-500 hover:text-cricket-600 transition"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          history.map((item) => (
            <div key={item.id} className="space-y-2">
              <div className="flex justify-end">
                <div className="bg-accent-600 text-white text-xs px-3.5 py-2 rounded-2xl rounded-br-sm max-w-[85%]">
                  {item.question}
                </div>
              </div>
              <div className="flex justify-start">
                <div className="bg-slate-100 dark:bg-navy-800 text-xs px-3.5 py-2.5 rounded-2xl rounded-bl-sm max-w-[88%] space-y-1.5">
                  <p className="leading-relaxed">{item.answer}</p>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>Source: {item.provider}</span>
                    <button
                      onClick={() => speak(item.answer)}
                      className="inline-flex items-center gap-1 hover:text-cricket-600"
                      title="Read aloud"
                    >
                      <Volume2 className="h-3 w-3" /> Listen
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
        {loading && (
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-cricket-500 live-pulse" />
            Querying match database...
          </div>
        )}
      </div>

      <div className="p-3 border-t border-slate-200 dark:border-navy-800 space-y-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {SUGGESTIONS.slice(0, 3).map((s) => (
            <button
              key={s}
              onClick={() => void ask(s)}
              className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-800 hover:bg-cricket-100 dark:hover:bg-cricket-700/30 transition"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleVoice}
            aria-label="Voice question"
            className={`p-2 rounded-lg border transition ${
              listening
                ? 'bg-red-500 text-white border-red-500 live-pulse'
                : 'border-slate-300 dark:border-navy-700 text-slate-600 dark:text-slate-300 hover:border-cricket-500'
            }`}
            title="Ask with voice"
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about top scorer, run rate, last over..."
            className="flex-1 rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cricket-600"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            aria-label="Send question"
            className="p-2 rounded-lg bg-cricket-600 hover:bg-cricket-700 disabled:opacity-50 text-white transition"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
