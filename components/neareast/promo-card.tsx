import type { CSSProperties } from "react";
import Image from "next/image";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import type { Promotion } from "@/lib/promotions";
import s from "./promo-card.module.css";

type PromoCardProps = {
  promotion: Promotion;
  isInTrip: boolean;
  /** 행사장을 여행에 담거나 뺀다. 행사장 사진이 없어 담을 수 없으면 주지 않는다. */
  onToggleTrip?: () => void;
};

/** 사진 피드에 섞여 나오는 행사 홍보 카드. 누르면 행사 사이트가 새 탭으로 열리고, 버튼으로 행사장을 여행에 담는다. */
export function PromoCard({ promotion, isInTrip, onToggleTrip }: PromoCardProps) {
  return (
    <article className={`photo-card ${s.card}`} style={{ "--photo-ratio": promotion.imageRatio } as CSSProperties}>
      <a className={`photo-card-image ${s.link}`} href={promotion.href} target="_blank" rel="noopener noreferrer"
        aria-label={`${promotion.title} 행사 사이트 방문 (새 탭) · ${promotion.organizer}`}>
        <Image src={promotion.image} alt={`${promotion.title} 포스터`} fill sizes="(max-width: 700px) 92vw, (max-width: 1100px) 45vw, 30vw" />
        <span className={s.badge}>동해 행사</span>
        <span className={s.visit}><ArrowUpRight aria-hidden="true" />사이트 방문</span>
      </a>
      {onToggleTrip && (
        <button type="button" className={`${s.tripButton} ${isInTrip ? s.isInTrip : ""}`} onClick={onToggleTrip} aria-pressed={isInTrip}
          aria-label={isInTrip ? `${promotion.title} 여행에 담김, 누르면 빼요` : `${promotion.title} 여행에 담기 (${promotion.venueName})`}>
          {isInTrip ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
          {isInTrip ? "담김" : "여행에 담기"}
        </button>
      )}
    </article>
  );
}
