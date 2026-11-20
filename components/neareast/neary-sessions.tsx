import type { NearyConversation } from "@/lib/api/neary-api";
import s from "./neary-sessions.module.css";

type NearySessionsProps = {
  conversations: NearyConversation[] | null;
  currentId: string | null;
  onSelect: (conversationId: string) => void;
};

function formatWhen(updatedAt: string): string {
  return new Date(updatedAt).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** 이전에 나눈 대화 목록. 고르면 그 대화의 내용을 다시 불러온다. */
export function NearySessions({ conversations, currentId, onSelect }: NearySessionsProps) {
  return (
    <div className={s.anchor}>
      <div className={s.panel} role="dialog" aria-label="이전 대화">
        <h2 className={s.heading}>이전 대화</h2>
        {conversations === null && <p className={s.empty} role="status">불러오고 있어요…</p>}
        {conversations?.length === 0 && <p className={s.empty}>아직 나눈 대화가 없어요.</p>}
        {conversations && conversations.length > 0 && (
          <ul className={s.list}>
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button type="button" className={s.item} aria-current={conversation.id === currentId ? "true" : undefined}
                  onClick={() => onSelect(conversation.id)}>
                  <strong>{conversation.title}</strong>
                  <small>{formatWhen(conversation.updatedAt)}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
