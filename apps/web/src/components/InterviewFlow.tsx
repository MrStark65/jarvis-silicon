"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ArrowRight } from "lucide-react";
import { api, saveDesignResult } from "@/lib/api";
import type { InterviewQuestion } from "@/lib/api";

export default function InterviewFlow() {
  const router = useRouter();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [question, setQuestion] = useState<InterviewQuestion | null>(null);
  const [answer, setAnswer] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(false);
  const [progress, setProgress] = useState(0);

  const start = async () => {
    setLoading(true);
    try {
      const session = await api.startInterview();
      setSessionId(session.session_id);
      setQuestion(session.current_question);
      setStarted(true);
      setProgress(1);
    } catch {
      alert("Failed to connect to API. Make sure the backend is running on port 8001.");
    } finally {
      setLoading(false);
    }
  };

  const submit = async (value: string | boolean) => {
    if (!sessionId || !question) return;
    setLoading(true);

    try {
      const session = await api.submitAnswer(sessionId, {
        question_id: question.id,
        value,
      });

      setProgress((p) => p + 1);
      setAnswer("");

      if (session.complete) {
        const result = await api.completeInterview(sessionId);
        saveDesignResult(result);
        router.push("/results");
      } else {
        setQuestion(session.current_question);
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed to submit answer");
    } finally {
      setLoading(false);
    }
  };

  if (!started) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-semibold text-zinc-100 mb-3">
          Tell us about your chip
        </h2>
        <p className="text-zinc-400 mb-8 max-w-md mx-auto">
          No engineering knowledge needed. We&apos;ll ask a few questions and design the
          perfect chip for your needs.
        </p>
        <button
          onClick={start}
          disabled={loading}
          className="inline-flex items-center gap-2 px-6 py-3 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-medium transition-colors disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          Start Interview
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  if (!question) return null;

  const totalQuestions = 8;

  return (
    <div className="max-w-xl mx-auto">
      <div className="mb-8">
        <div className="flex justify-between text-sm text-zinc-500 mb-2">
          <span>Question {progress} of {totalQuestions}</span>
          <span>{Math.round((progress / totalQuestions) * 100)}%</span>
        </div>
        <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
            style={{ width: `${(progress / totalQuestions) * 100}%` }}
          />
        </div>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8">
        <h3 className="text-xl font-medium text-zinc-100 mb-6">{question.question}</h3>

        {question.type === "choice" && question.options && (
          <div className="grid grid-cols-2 gap-3">
            {question.options.map((opt) => (
              <button
                key={opt}
                onClick={() => submit(opt)}
                disabled={loading}
                className="px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800/50 text-zinc-200 hover:border-cyan-500 hover:bg-cyan-500/10 transition-all text-sm font-medium disabled:opacity-50"
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {question.type === "boolean" && (
          <div className="flex gap-4">
            <button
              onClick={() => submit(true)}
              disabled={loading}
              className="flex-1 px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800/50 text-zinc-200 hover:border-green-500 hover:bg-green-500/10 transition-all font-medium disabled:opacity-50"
            >
              Yes
            </button>
            <button
              onClick={() => submit(false)}
              disabled={loading}
              className="flex-1 px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800/50 text-zinc-200 hover:border-red-500 hover:bg-red-500/10 transition-all font-medium disabled:opacity-50"
            >
              No
            </button>
          </div>
        )}

        {question.type === "text" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (answer.trim()) submit(answer.trim());
            }}
            className="flex gap-3"
          >
            <input
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Type your answer..."
              className="flex-1 px-4 py-3 rounded-xl bg-zinc-800 border border-zinc-700 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-cyan-500"
              autoFocus
            />
            <button
              type="submit"
              disabled={loading || !answer.trim()}
              className="px-5 py-3 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-medium transition-colors disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Next"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
