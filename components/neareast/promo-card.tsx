import type { CSSProperties } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { Promotion } from "@/lib/promotions";
import s from "./promo-card.module.css";

/** 사진 피드에 섞여 나오는 행사 홍보 카드. 누르면 행사 사이트가 새 탭으로 열린다. */
export function PromoCard({ promotion }: { promotion: Promotion }) {
  return (
    <article className={`photo-card ${s.card}`} style={{ "--photo-ratio": promotion.imageRatio } as CSSProperties}>
      <a className={`photo-card-image ${s.link}`} href={promotion.href} target="_blank" rel="noopener noreferrer"
        aria-label={`${promotion.title} 행사 사이트 방문 (새 탭) · ${promotion.organizer}`}>
        <Image src={promotion.image} alt={`${promotion.title} 포스터`} fill sizes="(max-width: 700px) 92vw, (max-width: 1100px) 45vw, 30vw" />
        <span className={s.badge}>동해 행사</span>
        <span className={s.visit}><ArrowUpRight aria-hidden="true" />사이트 방문</span>
      </a>
    </article>
  );
}
