"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import EmojiPicker from "@/components/emoji-picker";
import {
  blobToDataUrl,
  compressImageToDataUrl,
  formatDuration,
  pickAudioMimeType,
  type CompressedImage,
} from "@/lib/media";

const DEFAULT_BARS = [24, 38, 28, 46, 32, 54, 40, 28, 48, 34, 26, 36];

export default function MessageInput({
  onSend,
  onSendMedia,
  disabled,
  uploading,
}: {
  onSend: (content: string) => void;
  onSendMedia: (
    tipo: "audio" | "imagem",
    dataUrl: string,
    legenda?: string,
    nome?: string
  ) => Promise<void>;
  disabled?: boolean;
  uploading?: boolean;
}) {
  const [text, setText] = useState("");
  const [stagedImage, setStagedImage] = useState<CompressedImage | null>(null);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(DEFAULT_BARS);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);

  const composerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const meterRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const actionRef = useRef<"send" | "cancel">("cancel");

  const showError = useCallback((msg: string) => {
    setErrorMsg(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setErrorMsg(null), 5000);
  }, []);

  const cleanupRecorder = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (meterRef.current) {
      clearInterval(meterRef.current);
      meterRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    recorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      actionRef.current = "cancel";
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          /* ignore */
        }
      }
      cleanupRecorder();
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, [cleanupRecorder]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  useEffect(() => {
    if (!emojiOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) {
        setEmojiOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEmojiOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [emojiOpen]);

  const insertEmoji = useCallback((emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = el.value.slice(0, start) + emoji + el.value.slice(end);
    setText(next);
    const caret = start + emoji.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setStagedImage(compressed);
      setErrorMsg(null);
      setTimeout(() => textareaRef.current?.focus(), 40);
    } catch (err) {
      showError(err instanceof Error ? err.message : "Não consegui abrir a imagem.");
    }
  };

  const submit = async () => {
    if (disabled || uploading) return;
    setEmojiOpen(false);

    if (stagedImage) {
      const img = stagedImage;
      const caption = text.trim();
      setStagedImage(null);
      setText("");
      try {
        await onSendMedia("imagem", img.dataUrl, caption, img.nome);
      } catch (err) {
        setStagedImage(img);
        setText(caption);
        showError(err instanceof Error ? err.message : "Não consegui enviar a foto.");
      }
      return;
    }

    const value = text.trim();
    if (!value) return;
    onSend(value);
    setText("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  };

  const startRecording = async () => {
    if (disabled || uploading || recording) return;
    setEmojiOpen(false);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      showError("Seu navegador não suporta gravação de áudio.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mime = pickAudioMimeType();
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      actionRef.current = "send";

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const finalAction = actionRef.current;
        const recordedMime = recorder.mimeType || mime || "audio/webm";
        const chunks = [...chunksRef.current];
        chunksRef.current = [];
        cleanupRecorder();
        setRecording(false);
        setRecSeconds(0);
        setLiveBars(DEFAULT_BARS);

        if (finalAction !== "send" || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recordedMime });
        if (blob.size < 200) {
          showError("Áudio curto demais. Segure um pouco mais.");
          return;
        }
        void (async () => {
          try {
            const dataUrl = await blobToDataUrl(blob);
            await onSendMedia("audio", dataUrl, "", "audio.webm");
          } catch (err) {
            showError(err instanceof Error ? err.message : "Não consegui enviar o áudio.");
          }
        })();
      };

      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 32;
          source.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);
          meterRef.current = setInterval(() => {
            analyser.getByteFrequencyData(freqData);
            const nextBars = Array.from({ length: 12 }, (_, i) => {
              const val = freqData[i % freqData.length] ?? 0;
              return Math.max(20, Math.min(100, Math.round((val / 255) * 100) + 18));
            });
            setLiveBars(nextBars);
          }, 95);
        }
      } catch {
        /* medidor visual opcional */
      }

      recorder.start(250);
      setRecording(true);
      setRecSeconds(0);
      setErrorMsg(null);
      timerRef.current = setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      cleanupRecorder();
      showError("Permita o uso do microfone para enviar áudios.");
    }
  };

  const cancelRecording = () => {
    actionRef.current = "cancel";
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      cleanupRecorder();
      setRecording(false);
      setRecSeconds(0);
    }
  };

  const stopAndSendRecording = () => {
    actionRef.current = "send";
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const canSend = (text.trim().length > 0 || Boolean(stagedImage)) && !disabled && !uploading;

  return (
    <div className="ig-chat-footer pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div ref={composerRef} className="pointer-events-auto mx-auto max-w-2xl">
        {errorMsg && (
          <div className="animate-slide-up mb-2 flex items-center justify-between rounded-2xl border border-red-500/30 bg-red-500/15 px-3.5 py-2 text-xs text-red-400 backdrop-blur-md">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Fechar erro"
              className="ml-2 font-semibold hover:opacity-80"
            >
              ×
            </button>
          </div>
        )}

        {stagedImage && (
          <div className="ig-card animate-slide-up mb-2 flex items-center gap-3 rounded-2xl p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={stagedImage.dataUrl}
              alt={stagedImage.nome}
              className="h-14 w-14 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-[var(--ig-fg)]">{stagedImage.nome}</p>
              <p className="text-[11px] text-[var(--ig-fg-muted)]">
                {Math.max(1, Math.round(stagedImage.sizeBytes / 1024))} KB · Pronto para enviar
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStagedImage(null)}
              aria-label="Remover imagem"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ig-fg-muted)] transition hover:bg-[var(--ig-card-subtle)] hover:text-[var(--ig-fg)]"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {recording ? (
          <div className="ig-glass-pill flex min-h-[48px] items-center gap-2 rounded-[26px] px-2 py-1.5">
            <button
              type="button"
              onClick={cancelRecording}
              aria-label="Cancelar gravação"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-red-500 transition hover:bg-red-500/10 active:scale-90"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
            </button>

            <div className="flex flex-1 items-center gap-2.5 px-1">
              <span className="animate-rec-pulse h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" />
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ig-fg)]">
                {formatDuration(recSeconds)}
              </span>
              <div className="flex h-6 flex-1 items-center gap-1">
                {liveBars.map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className="w-1 flex-1 rounded-full bg-[var(--ig-accent)] transition-all duration-100"
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={stopAndSendRecording}
              aria-label="Enviar áudio"
              className="ig-bubble-out flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold shadow-sm transition active:scale-95"
            >
              <span>Enviar</span>
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          </div>
        ) : (
          <>
          {emojiOpen && !disabled && <EmojiPicker onSelect={insertEmoji} />}
          <div className="flex items-end gap-2">
          <div className="ig-glass-pill flex min-h-[46px] flex-1 items-end gap-1 rounded-full p-1.5 transition">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Enviar foto"
              title="Enviar foto"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ig-fg-muted)] transition hover:bg-[var(--ig-accent-soft)] hover:text-[var(--ig-accent)] active:scale-90 disabled:opacity-45"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
            </button>

            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={stagedImage ? "Adicione uma legenda..." : "Mensagem"}
              disabled={disabled}
              className="max-h-[120px] flex-1 resize-none bg-transparent px-1.5 py-2 text-[14.5px] leading-[1.35] text-[var(--ig-fg)] outline-none placeholder:text-[var(--ig-fg-subtle)] disabled:opacity-50"
            />

            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => setEmojiOpen((v) => !v)}
              aria-label="Escolher emoji"
              aria-expanded={emojiOpen}
              title="Emojis"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-90 disabled:opacity-45 ${
                emojiOpen
                  ? "bg-[var(--ig-accent-soft)] text-[var(--ig-accent)]"
                  : "text-[var(--ig-fg-muted)] hover:bg-[var(--ig-accent-soft)] hover:text-[var(--ig-accent)]"
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                <line x1="9" x2="9.01" y1="9" y2="9" />
                <line x1="15" x2="15.01" y1="9" y2="9" />
              </svg>
            </button>
          </div>

            {text.trim().length > 0 || stagedImage ? (
              <button
                type="button"
                onClick={() => void submit()}
                disabled={!canSend}
                aria-label="Enviar mensagem"
                className="ig-send-btn flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full text-white transition hover:opacity-95 active:scale-90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {uploading ? (
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8V0C5.4 0 0 5.4 0 12h4z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
                  </svg>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => void startRecording()}
                aria-label="Gravar áudio"
                title="Gravar áudio"
                className="ig-send-btn flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full text-white transition hover:opacity-95 active:scale-90 disabled:opacity-45"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-[20px] w-[20px]" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" x2="12" y1="19" y2="22" />
                </svg>
              </button>
            )}
          </div>
          </>
        )}
      </div>
    </div>
  );
}
