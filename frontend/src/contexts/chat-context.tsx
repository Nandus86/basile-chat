"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  NaoAutorizado,
  entrar,
  enviarMidia,
  historico,
  obterEu,
  outrasIgrejas,
  pedirCodigo,
  reagirMensagem,
  reenviarCodigo,
  trocarIgreja as pedirTroca,
  wsUrl,
} from "@/lib/api";
import type { CodigoEnviado, PedidoDeCodigo } from "@/lib/api";
import { notifyIncomingMessage } from "@/lib/notifications";
import { WsClient } from "@/lib/ws-client";
import type { Conta, IgrejaParaEscolher, Message, MensagemServidor, Sender, WsIncoming } from "@/types";

interface ChatContextValue {
  conta: Conta | null;
  carregando: boolean;
  messages: Message[];
  isConnected: boolean;
  isBasileTyping: boolean;
  hasMore: boolean;
  historyLoaded: boolean;
  loadingOlder: boolean;
  mediaUploading: boolean;
  /** Pede o código (ou devolve as igrejas para escolher quando a pessoa está em mais de uma). */
  pedirCodigo: (usuario: string, igrejaId?: string) => Promise<PedidoDeCodigo>;
  reenviarCodigo: (desafio: string) => Promise<CodigoEnviado>;
  /** Confere o código e abre a conversa. */
  confirmarCodigo: (desafio: string, codigo: string) => Promise<void>;
  /** Outras igrejas da pessoa (vazio = o botão "Trocar de igreja" não aparece). */
  outras: IgrejaParaEscolher[];
  trocarIgreja: (igrejaId: string) => Promise<void>;
  sendMessage: (content: string, optionId?: string | null) => void;
  sendMedia: (tipo: "audio" | "imagem", dataUrl: string, legenda?: string, nome?: string) => Promise<void>;
  reactToMessage: (message: Message, emoji: string) => void;
  loadOlder: () => Promise<void>;
  logout: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

const STORAGE_KEY = "basile_sessao";
const ESPERA_RESPOSTA_MS = 90000;
const PAGE_SIZE = 50;

interface SessaoSalva {
  token: string;
  conta: Conta;
}

function uid(): string {
  return `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function paraTela(m: MensagemServidor): Message {
  return {
    id: `s-${m.id}`,
    serverId: m.id,
    content: m.texto,
    sender: m.autor === "pessoa" ? "user" : "basile",
    timestamp: new Date(m.em).getTime(),
    provisional: m.provisoria,
    options: m.opcoes ?? [],
    attachment: m.anexo ?? null,
    cards: m.cartoes ?? [],
    reactions: m.reacoes ?? {},
  };
}

/** Junta uma mensagem do servidor na lista: sem repetir, trocando a "enviando…" pela confirmada. */
function juntar(lista: Message[], nova: Message, replaceTempId?: string): Message[] {
  if (lista.some((m) => m.serverId === nova.serverId)) return lista;
  let base = lista;
  if (nova.sender === "user") {
    let idx = replaceTempId ? lista.findIndex((m) => m.id === replaceTempId) : -1;
    if (idx < 0 && nova.attachment) {
      idx = lista.findIndex((m) => m.pending && m.attachment?.tipo === nova.attachment?.tipo);
    }
    if (idx < 0) {
      idx = lista.findIndex((m) => m.pending && !m.attachment && m.content === nova.content);
    }
    if (idx >= 0) base = [...lista.slice(0, idx), ...lista.slice(idx + 1)];
  }
  return [...base, nova].sort(
    (a, b) => a.timestamp - b.timestamp || (a.serverId ?? Number.MAX_SAFE_INTEGER) - (b.serverId ?? Number.MAX_SAFE_INTEGER)
  );
}

function contaMudou(a: Conta, b: Conta): boolean {
  return (
    a.nome !== b.nome ||
    a.igreja_nome !== b.igreja_nome ||
    (a.assistente_nome ?? null) !== (b.assistente_nome ?? null) ||
    (a.saudacao ?? null) !== (b.saudacao ?? null) ||
    (a.igreja_foto ?? null) !== (b.igreja_foto ?? null)
  );
}

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [sessao, setSessao] = useState<SessaoSalva | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isBasileTyping, setIsBasileTyping] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [outras, setOutras] = useState<IgrejaParaEscolher[]>([]);
  const wsRef = useRef<WsClient | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessaoRef = useRef<SessaoSalva | null>(null);

  useEffect(() => {
    sessaoRef.current = sessao;
  }, [sessao]);

  const pararDeDigitar = useCallback(() => {
    setIsBasileTyping(false);
    if (typingTimer.current) clearTimeout(typingTimer.current);
  }, []);

  const logout = useCallback(() => {
    wsRef.current?.disconnect();
    wsRef.current = null;
    sessaoRef.current = null;
    setSessao(null);
    setMessages([]);
    setOutras([]);
    setHasMore(false);
    setHistoryLoaded(false);
    setLoadingOlder(false);
    setMediaUploading(false);
    setIsConnected(false);
    pararDeDigitar();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* navegador sem armazenamento */
    }
  }, [pararDeDigitar]);

  const handleWsMessage = useCallback(
    (data: WsIncoming) => {
      if (data.tipo === "reacao") {
        setMessages((prev) =>
          prev.map((m) => (m.serverId === data.mensagem_id ? { ...m, reactions: data.reacoes ?? {} } : m))
        );
        return;
      }
      if (data.tipo !== "mensagem") return;
      const nova = paraTela(data.mensagem);
      if (nova.sender === "basile" && !nova.provisional) {
        pararDeDigitar();
        const contaAtual = sessaoRef.current?.conta;
        if (contaAtual) {
          const preview =
            nova.content ||
            (nova.attachment?.tipo === "imagem"
              ? "Enviou uma foto"
              : nova.attachment?.tipo === "audio"
                ? "Enviou um áudio"
                : nova.attachment
                  ? "Enviou um anexo"
                  : "Nova mensagem");
          void notifyIncomingMessage({
            title: contaAtual.igreja_nome,
            body: preview,
            icon: contaAtual.igreja_foto || "/icon-192.png",
          });
        }
      }
      setMessages((prev) => juntar(prev, nova));
    },
    [pararDeDigitar]
  );

  const abrir = useCallback(
    async (s: SessaoSalva) => {
      wsRef.current?.disconnect();
      sessaoRef.current = s;
      setSessao(s);
      setHistoryLoaded(false);
      outrasIgrejas(s.token).then(setOutras).catch(() => setOutras([]));

      obterEu(s.token)
        .then((contaAtualizada) => {
          setSessao((prev) => {
            if (!prev || prev.token !== s.token) return prev;
            if (!contaMudou(prev.conta, contaAtualizada)) return prev;
            const atualizada: SessaoSalva = { token: prev.token, conta: contaAtualizada };
            sessaoRef.current = atualizada;
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(atualizada));
            } catch {
              /* ignore */
            }
            return atualizada;
          });
        })
        .catch((erro) => {
          if (erro instanceof NaoAutorizado) logout();
        });

      try {
        const lista = await historico(s.token);
        setMessages(lista.map(paraTela));
        setHasMore(lista.length >= PAGE_SIZE);
      } catch (erro) {
        if (erro instanceof NaoAutorizado) {
          logout();
          return;
        }
      } finally {
        setHistoryLoaded(true);
      }
      const client = new WsClient(wsUrl(), s.token, logout);
      client.onMessage(handleWsMessage);
      client.onStatus(setIsConnected);
      client.connect();
      wsRef.current = client;
    },
    [handleWsMessage, logout]
  );

  const guardarEAbrir = useCallback(
    async (s: SessaoSalva) => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
      } catch {
        /* navegador sem armazenamento: vale só nesta aba */
      }
      setMessages([]);
      setHasMore(false);
      setHistoryLoaded(false);
      await abrir(s);
    },
    [abrir]
  );

  const confirmarCodigo = useCallback(
    async (desafio: string, codigo: string) => {
      const r = await entrar(desafio, codigo);
      await guardarEAbrir({ token: r.token, conta: r.conta });
    },
    [guardarEAbrir]
  );

  const trocarIgreja = useCallback(
    async (igrejaId: string) => {
      if (!sessao) return;
      const r = await pedirTroca(sessao.token, igrejaId);
      await guardarEAbrir({ token: r.token, conta: r.conta });
    },
    [sessao, guardarEAbrir]
  );

  const loadOlder = useCallback(async () => {
    const atual = sessaoRef.current;
    if (!atual || loadingOlder || !hasMore) return;
    const serverIds = messages
      .map((m) => m.serverId)
      .filter((id): id is number => typeof id === "number");
    if (serverIds.length === 0) {
      setHasMore(false);
      return;
    }
    const oldest = Math.min(...serverIds);
    setLoadingOlder(true);
    try {
      const lista = await historico(atual.token, oldest);
      setMessages((prev) => {
        let next = prev;
        for (const item of lista) {
          next = juntar(next, paraTela(item));
        }
        return next;
      });
      setHasMore(lista.length >= PAGE_SIZE);
    } catch (erro) {
      if (erro instanceof NaoAutorizado) logout();
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMore, loadingOlder, logout, messages]);

  const sendMessage = useCallback(
    (content: string, optionId?: string | null) => {
      const text = content.trim();
      if (!text || !wsRef.current) return;
      if (!wsRef.current.send({ tipo: "mensagem", texto: text, opcao_id: optionId ?? undefined })) return;
      setMessages((prev) => [
        ...prev,
        { id: uid(), content: text, sender: "user" as Sender, timestamp: Date.now(), pending: true },
      ]);
      setIsBasileTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setIsBasileTyping(false), ESPERA_RESPOSTA_MS);
    },
    []
  );

  const sendMedia = useCallback(
    async (tipo: "audio" | "imagem", dataUrl: string, legenda = "", nome?: string) => {
      const atual = sessaoRef.current;
      if (!atual) throw new Error("Sessão encerrada. Entre de novo.");
      const tempId = uid();
      const cleanCaption = legenda.trim();
      const optimistic: Message = {
        id: tempId,
        content: cleanCaption,
        sender: "user",
        timestamp: Date.now(),
        pending: true,
        attachment: { tipo, url: dataUrl, nome: nome ?? null },
      };
      setMessages((prev) => [...prev, optimistic]);
      setMediaUploading(true);
      setIsBasileTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setIsBasileTyping(false), ESPERA_RESPOSTA_MS);

      try {
        const saved = await enviarMidia(atual.token, {
          tipo,
          data_url: dataUrl,
          legenda: cleanCaption,
          nome,
        });
        setMessages((prev) => juntar(prev, paraTela(saved), tempId));
      } catch (erro) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        pararDeDigitar();
        if (erro instanceof NaoAutorizado) {
          logout();
          throw new Error("Sua sessão expirou. Entre novamente.");
        }
        throw erro;
      } finally {
        setMediaUploading(false);
      }
    },
    [logout, pararDeDigitar]
  );

  const reactToMessage = useCallback(
    (message: Message, emoji: string) => {
      if (!message.serverId) return;
      const atual = sessaoRef.current;
      const prevReactions = message.reactions ?? {};
      const nextEmoji = prevReactions.pessoa === emoji ? "" : emoji;
      const nextReactions = { ...prevReactions };
      if (nextEmoji) {
        nextReactions.pessoa = nextEmoji;
      } else {
        delete nextReactions.pessoa;
      }

      setMessages((prev) =>
        prev.map((m) => (m.serverId === message.serverId ? { ...m, reactions: nextReactions } : m))
      );

      const sent = wsRef.current?.send({
        tipo: "reacao",
        mensagem_id: message.serverId,
        emoji: nextEmoji,
      });
      if (!sent && atual) {
        reagirMensagem(atual.token, message.serverId, nextEmoji)
          .then((saved) => {
            setMessages((prev) =>
              prev.map((m) => (m.serverId === saved.id ? { ...m, reactions: saved.reacoes ?? {} } : m))
            );
          })
          .catch(() => {
            setMessages((prev) =>
              prev.map((m) => (m.serverId === message.serverId ? { ...m, reactions: prevReactions } : m))
            );
          });
      }
    },
    []
  );

  // volta a conectar quando o app volta para a tela (celular bloqueado, troca de aba)
  useEffect(() => {
    const acordar = () => {
      if (document.visibilityState === "visible") wsRef.current?.wake();
    };
    document.addEventListener("visibilitychange", acordar);
    window.addEventListener("online", acordar);
    return () => {
      document.removeEventListener("visibilitychange", acordar);
      window.removeEventListener("online", acordar);
    };
  }, []);

  useEffect(() => {
    let ativo = true;
    const iniciar = async () => {
      await Promise.resolve();
      if (!ativo) return;
      let salva: SessaoSalva | null = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        salva = raw ? (JSON.parse(raw) as SessaoSalva) : null;
      } catch {
        salva = null;
      }
      if (salva?.token && salva.conta) {
        await abrir(salva);
      }
      if (ativo) setCarregando(false);
    };
    void iniciar();
    return () => {
      ativo = false;
      wsRef.current?.disconnect();
    };
  }, [abrir]);

  const value = useMemo<ChatContextValue>(
    () => ({
      conta: sessao?.conta ?? null,
      carregando,
      messages,
      isConnected,
      isBasileTyping,
      hasMore,
      historyLoaded,
      loadingOlder,
      mediaUploading,
      pedirCodigo,
      reenviarCodigo,
      confirmarCodigo,
      outras,
      trocarIgreja,
      sendMessage,
      sendMedia,
      reactToMessage,
      loadOlder,
      logout,
    }),
    [
      sessao,
      carregando,
      messages,
      isConnected,
      isBasileTyping,
      hasMore,
      historyLoaded,
      loadingOlder,
      mediaUploading,
      confirmarCodigo,
      outras,
      trocarIgreja,
      sendMessage,
      sendMedia,
      reactToMessage,
      loadOlder,
      logout,
    ]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat deve ser usado dentro de ChatProvider");
  return ctx;
}

export type { Sender };
