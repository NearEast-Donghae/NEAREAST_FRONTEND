import type { NearyConversation } from "@/lib/api/neary-api";
import s from "./neary-sessions.module.css";

type NearySessionsProps = {
  conversations: NearyConversation[] | null;
  /** 목록을 불러오지 못했다. 대화가 없는 것과 구분해 알린다. */
  hasFailed: boolean;
  currentId: string | null;
  onSelect: (conversationId: string) => void;
};

function formatWhen(updatedAt: string): string {
  return new Date(updatedAt).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** 지난 대화 목록. 고르면 그 대화의 내용을 다시 불러온다. */
export function NearySessions({ conversations, hasFailed, currentId, onSelect }: NearySessionsProps) {
  return (
    <div className={s.anchor}>
      <div className={s.panel} role="dialog" aria-label="지난 대화">
        <h2 className={s.heading}>지난 대화</h2>
        {hasFailed && <p className={s.empty} role="alert">대화 목록을 불러오지 못했어요. 닫았다가 다시 열어 주세요.</p>}
        {conversations === null && !hasFailed && <p className={s.empty} role="status">불러오고 있어요…</p>}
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
