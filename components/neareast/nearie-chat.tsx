"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowRight, ArrowUp, Plus, Sparkles } from "lucide-react";
import type { AuthUser } from "@/lib/api/auth-api";
import { createConversation, sendConversationMessage } from "@/lib/api/conversation-api";
import { generateItineraryFromChat, type Itinerary, type PlanningConditions } from "@/lib/api/itinerary-api";
import {
  NEARY_LOGIN_REQUIRED_MESSAGE,
  NEARY_STARTER_PROMPTS,
  NEARY_WELCOME_MESSAGE,
  getChatErrorMessage,
  getGenerationErrorMessage,
  getInfeasibleMessage,
} from "@/lib/neary-messages";
import { ItineraryPopup } from "./itinerary-popup";
import styles from "./nearie.module.css";

const MAX_MESSAGE_COUNT = 60;
const MAX_INPUT_LENGTH = 1000;

type ChatMessage = {
  id: string;
  author: "user" | "neary";
  text: string;
  sentAt: Date;
  isError?: boolean;
};

type NearyStatus = "idle" | "answering" | "planning";

type NearieChatProps = {
  currentUser: AuthUser | null;
  onRequestLogin: () => void;
  onOpenSaved: () => void;
};

const WELCOME_CHAT_MESSAGE: ChatMessage = { id: "welcome", author: "neary", text: NEARY_WELCOME_MESSAGE, sentAt: new Date() };

const STATUS_LABELS: Record<Exclude<NearyStatus, "idle">, string> = {
  answering: "Neary가 답을 쓰고 있어요",
  planning: "도보 경로를 계산해 일정을 짜고 있어요",
};

function createMessage(author: ChatMessage["author"], text: string, isError = false): ChatMessage {
  return { id: crypto.randomUUID(), author, text, sentAt: new Date(), isError };
}

function formatSentTime(sentAt: Date): string {
  return sentAt.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
}

export function NearieChat({ currentUser, onRequestLogin, onOpenSaved }: NearieChatProps) {
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [quickReplies, setQuickReplies] = useState<string[]>(NEARY_STARTER_PROMPTS);
  const [nearyStatus, setNearyStatus] = useState<NearyStatus>("idle");
  const [itinerary, setItinerary] = useState<Itinerary | null>(null);
  const [isItineraryOpen, setIsItineraryOpen] = useState(false);
  const conversationIdRef = useRef<string | null>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const isLoggedIn = currentUser !== null;
  const isBusy = nearyStatus !== "idle";

  useEffect(() => {
    const messageList = messageListRef.current;
    if (messageList) messageList.scrollTop = messageList.scrollHeight;
  }, [messages, nearyStatus, isLoggedIn]);

  const appendMessage = (message: ChatMessage) => {
    setMessages((currentMessages) => [...currentMessages, message].slice(-MAX_MESSAGE_COUNT));
  };

  const startNewConversation = () => {
    conversationIdRef.current = null;
    setMessages([]);
    setItinerary(null);
    setQuickReplies(NEARY_STARTER_PROMPTS);
  };

  const getConversationId = async (firstMessage: string): Promise<string> => {
    conversationIdRef.current ??= await createConversation(firstMessage);
    return conversationIdRef.current;
  };

  const planItinerary = async (conversationId: string, conditions: PlanningConditions) => {
    setNearyStatus("planning");
    try {
      const generation = await generateItineraryFromChat(conversationId, conditions);
      if (generation.itinerary === null) {
        appendMessage(createMessage("neary", getInfeasibleMessage(generation)));
        return;
      }

      setItinerary(generation.itinerary);
      setIsItineraryOpen(true);
      appendMessage(createMessage("neary", "일정을 완성했어요. 열린 창에서 하루 동선을 확인해 보세요."));
    } catch (error) {
      appendMessage(createMessage("neary", getGenerationErrorMessage(error), true));
    }
  };

  const sendMessage = async (rawText: string) => {
    const userMessage = rawText.trim();
    if (userMessage === "" || isBusy || !isLoggedIn) return;

    setInputText("");
    setQuickReplies([]);
    appendMessage(createMessage("user", userMessage));
    setNearyStatus("answering");

    try {
      const conversationId = await getConversationId(userMessage);
      const chatResponse = await sendConversationMessage(conversationId, userMessage);

      appendMessage(createMessage("neary", chatResponse.reply));
      setQuickReplies(chatResponse.chips);
      if (chatResponse.action?.type === "plan_request") {
        await planItinerary(conversationId, chatResponse.action.payload);
      }
    } catch (error) {
      appendMessage(createMessage("neary", getChatErrorMessage(error), true));
    } finally {
      setNearyStatus("idle");
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(inputText);
  };

  // Enter는 보내기, Shift+Enter는 줄바꿈. 한글 조합 중에 누른 Enter는 글자를 확정하는 용도라 보내지 않는다
  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;

    event.preventDefault();
    const isComposing = event.nativeEvent.isComposing || event.keyCode === 229;
    if (!isComposing) void sendMessage(inputText);
  };

  return (
    <section className={styles.chat} aria-label="Neary와 여행 대화">
      <header className={styles.chatHeader}>
        <NearyAvatar size="large" />
        <div>
          <h1>Neary</h1>
          <p>취향에서 일정까지, 하나의 대화로</p>
        </div>
        <button
          type="button"
          className={styles.newChatButton}
          aria-label="새 대화 시작"
          onClick={startNewConversation}
          disabled={isBusy}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </header>

      <div ref={messageListRef} className={styles.messages} role="log" aria-label="대화 기록" tabIndex={0}>
        <MessageBubble message={WELCOME_CHAT_MESSAGE} hideTime />
        {messages.map((message) => <MessageBubble key={message.id} message={message} />)}
        {isBusy && <TypingIndicator label={STATUS_LABELS[nearyStatus as Exclude<NearyStatus, "idle">]} />}

        {!isLoggedIn && (
          <div className={styles.inlineCard}>
            <p>{NEARY_LOGIN_REQUIRED_MESSAGE}</p>
            <button type="button" className="button-primary" onClick={onRequestLogin}>로그인하고 대화하기</button>
          </div>
        )}

        {itinerary && !isItineraryOpen && !isBusy && (
          <button type="button" className={styles.reopenButton} onClick={() => setIsItineraryOpen(true)}>
            완성된 일정 다시 보기 <ArrowRight size={14} aria-hidden="true" />
          </button>
        )}

        {isLoggedIn && !isBusy && quickReplies.length > 0 && (
          <div className={styles.quickReplies} aria-label="추천 질문">
            {quickReplies.map((prompt) => (
              <button type="button" key={prompt} onClick={() => void sendMessage(prompt)}>
                {prompt} <ArrowRight size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>

      <form className={styles.composer} onSubmit={handleSubmit}>
        <textarea
          aria-label="Neary에게 여행 요청"
          placeholder={isLoggedIn ? "어떤 장면을 보고 싶은지, 편하게 이야기해 주세요." : "로그인하면 Neary와 대화할 수 있어요."}
          value={inputText}
          maxLength={MAX_INPUT_LENGTH}
          rows={2}
          disabled={!isLoggedIn}
          onChange={(event) => setInputText(event.target.value)}
          onKeyDown={handleComposerKeyDown}
        />
        <div className={styles.composerFooter}>
          <small>AI 답변은 틀릴 수 있어요 · 열차 시간과 경로는 출발 전에 한 번 더 확인해 주세요</small>
          <button type="submit" disabled={inputText.trim() === "" || isBusy || !isLoggedIn} aria-label="메시지 보내기">
            <ArrowUp size={18} aria-hidden="true" />
          </button>
        </div>
      </form>

      {itinerary && isItineraryOpen && (
        <ItineraryPopup itinerary={itinerary} onClose={() => setIsItineraryOpen(false)} onOpenSaved={onOpenSaved} />
      )}
    </section>
  );
}

function NearyAvatar({ size = "small" }: { size?: "small" | "large" }) {
  const isLarge = size === "large";

  return (
    <span className={`${styles.avatar} ${isLarge ? styles.avatarLarge : ""}`} aria-hidden="true">
      <Sparkles size={isLarge ? 18 : 15} />
    </span>
  );
}

function MessageBubble({ message, hideTime = false }: { message: ChatMessage; hideTime?: boolean }) {
  const isUser = message.author === "user";

  return (
    <div className={`${styles.messageRow} ${isUser ? styles.userRow : styles.nearyRow}`}>
      {!isUser && <NearyAvatar />}
      <div className={styles.messageBody}>
        {!isUser && <span className={styles.author}>NEARY</span>}
        <p className={`${styles.bubble} ${message.isError ? styles.errorBubble : ""}`}>
          <span className="sr-only">{isUser ? "나: " : "Neary: "}</span>
          {message.text}
        </p>
        {!hideTime && <time className={styles.time}>{formatSentTime(message.sentAt)}</time>}
      </div>
    </div>
  );
}

function TypingIndicator({ label }: { label: string }) {
  return (
    <div className={`${styles.messageRow} ${styles.nearyRow}`} role="status">
      <NearyAvatar />
      <div className={styles.messageBody}>
        <span className={styles.author}>NEARY</span>
        <div className={`${styles.bubble} ${styles.typing}`}>
          <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}
