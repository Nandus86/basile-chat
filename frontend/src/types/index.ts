export type Sender = "user" | "basile";
export type ThemeMode = "dark" | "light";

/** A pessoa logada: uma conta por pessoa e igreja (vem do cadastro da igreja). */
export interface Conta {
  id: number;
  nome: string;
  igreja_id: string;
  igreja_nome: string;
  assistente_nome?: string | null;
  saudacao?: string | null;
  igreja_foto?: string | null;
}

export interface IgrejaParaEscolher {
  igreja_id: string;
  igreja_nome: string;
}

/** Opção de enquete, lista ou botão (o id é o que o WhatsApp devolveria ao escolher). */
export interface Opcao {
  titulo: string;
  id?: string | null;
  secao?: string | null;
}

export interface Anexo {
  tipo: "imagem" | "audio" | "video" | "documento";
  url: string;
  nome?: string | null;
}

/** O que a assistente fez de verdade na resposta ("Contato encaminhado", "Pedido encaminhado"…). */
export interface Cartao {
  tipo: string;
  titulo: string;
  linhas: { rotulo: string; valor: string }[];
  situacao?: string;
}

export type Reacoes = Partial<Record<"pessoa" | "igreja", string>>;

/** Mensagem como o mensageiro guarda e entrega. */
export interface MensagemServidor {
  id: number;
  conta_id: number;
  autor: "pessoa" | "igreja";
  texto: string;
  em: string;
  provisoria: boolean;
  opcoes?: Opcao[];
  anexo?: Anexo | null;
  cartoes?: Cartao[];
  reacoes?: Reacoes;
}

/** Mensagem como a tela mostra. */
export interface Message {
  id: string;
  serverId?: number;
  content: string;
  sender: Sender;
  timestamp: number;
  provisional?: boolean;   // "só um instante…" enquanto o Basile pensa
  pending?: boolean;       // enviada, esperando o servidor confirmar
  failed?: boolean;        // erro ao enviar
  options?: Opcao[];       // enquete/lista/botões: a pessoa toca para responder
  attachment?: Anexo | null;
  cards?: Cartao[];        // cartões de ação, abaixo do balão
  reactions?: Reacoes;     // reações com emoji: { pessoa, igreja }
}

export type WsIncoming =
  | { tipo: "pronto" }
  | { tipo: "pong" }
  | { tipo: "erro"; detalhe: string }
  | { tipo: "mensagem"; mensagem: MensagemServidor }
  | { tipo: "reacao"; mensagem_id: number; reacoes: Reacoes };
