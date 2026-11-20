"use client"

import Image from "next/image"
import { Check } from "lucide-react"
import s from "./journal.module.css"
import { photos, tasteChoices, type PhotoCategory } from "@/lib/neareast-data"

const descriptions: Record<PhotoCategory, string> = {
  바다: "파도가 머무는 해안의 장면",
  철도: "선로와 열차가 이어지는 풍경",
  마을: "항구의 골목과 오래된 표정",
  겨울: "계절이 남긴 고요한 순간",
}

type TasteViewProps = { selected: PhotoCategory[]; onToggle: (category: PhotoCategory) => void }

export function TasteView({ selected, onToggle }: TasteViewProps) {
  return (
    <div className={s.accountTastes} role="group" aria-label="좋아하는 풍경">
      {tasteChoices.map((category) => {
        const photo = photos.find((item) => item.category === category)!
        const active = selected.includes(category)
        return <button type="button" key={category} className={`taste-card ${active ? "is-selected" : ""}`} onClick={() => onToggle(category)} aria-pressed={active}>
          <span className="taste-image"><Image src={photo.image!} alt="" fill sizes="(max-width: 520px) 42vw, 220px" /></span>
          <span className="taste-card-bottom"><span><strong>{category}</strong><em>{descriptions[category]}</em></span><span className="taste-check">{active ? <Check aria-hidden="true" /> : null}</span></span>
        </button>
      })}
    </div>
  )
}
