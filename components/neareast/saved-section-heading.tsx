import type { ReactNode } from "react";
import styles from "./journal.module.css";

type SavedSectionHeadingProps = {
  titleId: string;
  title: string;
  description: ReactNode;
  action: ReactNode;
};

/** 보관함 각 칸(내가 찍은 사진, 여행 계획)의 머리줄: 왼쪽에 제목·설명, 오른쪽 끝에 주요 버튼 */
export function SavedSectionHeading({ titleId, title, description, action }: SavedSectionHeadingProps) {
  return (
    <div className={styles.savedSectionHeading}>
      <div>
        <h2 id={titleId}>{title}</h2>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
