import creditsJson from "@/public/neareast/credits.json"

export type PhotoCategory = "바다" | "철도" | "마을" | "겨울"
export type SectionId = "explore" | "map" | "planner" | "saved" | "mypage"

export type PhotoCredit = {
  id: string
  title: string
  photographer: string
  provider: string
  photographedAt: string
  sourceUrl: string
  licenseName: string
  licenseUrl: string
  attribution: string
  image: string | null
}

export type Photo = PhotoCredit & {
  placeId?: string
  routeCoordinatesAvailable?: boolean
  /** 이 사진을 저장한 사람 수. 예전 백엔드에서는 없다. */
  apiSaveCount?: number
  publicationStatus?: string
  captureTimeLabel?: string
  estimatedTimeLabel?: string
  descriptionIsEstimated?: boolean
  displayTitle: string
  category: PhotoCategory
  location: string
  description: string
  latitude: number
  longitude: number
  tags: string[]
  aspect: "portrait" | "landscape" | "wide"
  userScene?: { placeId: string; hasCoordinates: boolean }
}

const credits = creditsJson as PhotoCredit[]

const scenes: Record<string, Omit<Photo, keyof PhotoCredit>> = {
  "3544318": {
    displayTitle: "묵호항 수변공원",
    category: "바다",
    location: "묵호항 수변공원",
    description: "항구의 리듬과 동해의 바람이 한 장면에 머무는 곳.",
    latitude: 37.5486,
    longitude: 129.1162,
    tags: ["항구", "산책", "바다"],
    aspect: "landscape",
  },
  "3544320": {
    displayTitle: "망상해변의 여백",
    category: "바다",
    location: "망상해변",
    description: "넓게 열린 해변에서 파도와 빛의 간격을 바라보세요.",
    latitude: 37.5938,
    longitude: 129.0893,
    tags: ["해변", "수평선", "산책"],
    aspect: "portrait",
  },
  "3544333": {
    displayTitle: "묵호등대 아래에서",
    category: "마을",
    location: "묵호등대",
    description: "언덕 끝 등대에서 오래된 항구와 바다를 내려다봅니다.",
    latitude: 37.5557,
    longitude: 129.1198,
    tags: ["등대", "언덕", "전망"],
    aspect: "portrait",
  },
  "3544334": {
    displayTitle: "묵호항의 하루",
    category: "바다",
    location: "묵호항",
    description: "배가 오가고 시간이 천천히 흘러가는 항구의 풍경.",
    latitude: 37.5503,
    longitude: 129.116,
    tags: ["항구", "배", "풍경"],
    aspect: "wide",
  },
  "2907571": {
    displayTitle: "눈 내린 묵호항",
    category: "겨울",
    location: "묵호항",
    description: "눈이 내려 더 고요해진 겨울 항구의 순간.",
    latitude: 37.5503,
    longitude: 129.116,
    tags: ["겨울", "눈", "항구"],
    aspect: "landscape",
  },
  "2907618": {
    displayTitle: "설국열차가 지나간 자리",
    category: "철도",
    location: "묵호역 인근",
    description: "겨울 풍경 사이로 이어지는 동해선의 선로.",
    latitude: 37.5476,
    longitude: 129.1098,
    tags: ["철도", "겨울", "기차"],
    aspect: "wide",
  },
  "2563881": {
    displayTitle: "묵호항, 밤의 온도",
    category: "바다",
    location: "묵호항",
    description: "불빛이 번지는 밤, 낮과 다른 항구의 표정을 만납니다.",
    latitude: 37.5503,
    longitude: 129.116,
    tags: ["야경", "항구", "밤"],
    aspect: "portrait",
  },
  "2943782": {
    displayTitle: "추암 촛대바위",
    category: "바다",
    location: "추암 촛대바위",
    description: "바다 위 바위와 아침 빛이 만들어내는 동해의 상징.",
    latitude: 37.4748,
    longitude: 129.1595,
    tags: ["바위", "일출", "바다"],
    aspect: "portrait",
  },
  "2550623": {
    displayTitle: "추암해수욕장의 파도",
    category: "바다",
    location: "추암해수욕장",
    description: "해안선을 따라 천천히 걸으며 파도 소리에 집중해요.",
    latitude: 37.4736,
    longitude: 129.159,
    tags: ["해변", "파도", "산책"],
    aspect: "landscape",
  },
  "1928064": {
    displayTitle: "바다 곁의 추암역",
    category: "철도",
    location: "추암역",
    description: "바다와 가까운 작은 역에서 열차가 지나가는 순간을 기다립니다.",
    latitude: 37.479,
    longitude: 129.1594,
    tags: ["역", "철도", "추암"],
    aspect: "portrait",
  },
  "commons:3759143": {
    displayTitle: "묵호항선의 풍경",
    category: "철도",
    location: "묵호역 인근",
    description: "항구와 맞닿은 철길의 풍경을 담은 기록.",
    latitude: 37.5476,
    longitude: 129.1098,
    tags: ["철도", "항구", "기록"],
    aspect: "wide",
  },
  "commons:89070800": {
    displayTitle: "묵호역 플랫폼",
    category: "철도",
    location: "묵호역",
    description: "열차를 기다리는 시간마저 여행의 장면이 되는 곳.",
    latitude: 37.5476,
    longitude: 129.1098,
    tags: ["역", "플랫폼", "철도"],
    aspect: "landscape",
  },
  "commons:93862411": {
    displayTitle: "동해역을 지나는 누리로",
    category: "철도",
    location: "동해역",
    description: "동해선의 하루를 이어주는 열차와 플랫폼.",
    latitude: 37.5005,
    longitude: 129.1242,
    tags: ["열차", "동해역", "철도"],
    aspect: "wide",
  },
  "commons:131648425": {
    displayTitle: "동해역의 선로",
    category: "철도",
    location: "동해역",
    description: "도시의 가장자리를 따라 다음 풍경으로 이어지는 선로.",
    latitude: 37.5005,
    longitude: 129.1242,
    tags: ["선로", "동해역", "철도"],
    aspect: "landscape",
  },
}

export const photos: Photo[] = credits.flatMap((credit) => {
  const scene = scenes[credit.id]
  return scene && credit.image ? [{ ...credit, ...scene }] : []
})

export const categories = ["전체", "바다", "철도", "마을", "겨울"] as const
export const tasteChoices = ["바다", "철도", "마을", "겨울"] as const
export const dateForPhoto = (value: string) => {
  if (/^\d{4}$/.test(value)) return `${value}년 · 월·일 정보 미제공`
  if (/^\d{4}-\d{2}$/.test(value)) return `${value.slice(0, 4)}년 ${Number(value.slice(5))}월 · 일 정보 미제공`
  if (/^\d{4}00$/.test(value)) return `${value.slice(0, 4)}년 · 월 정보 미제공`
  if (/^\d{6}$/.test(value)) return `${value.slice(0, 4)}년 ${Number(value.slice(4))}월`
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-")
    return `${year}년 ${Number(month)}월 ${Number(day)}일`
  }
  return value
}
