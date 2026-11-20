import { NearieChat } from "./nearie-chat";
import type { TripPlan } from "@/lib/neareast-trip";
import s from "./nearie.module.css";

type Props = {
  onOpenSaved: () => void;
  photos: import("@/lib/neareast-data").Photo[];
  userId: string;
  trip: TripPlan;
  setTrip: (trip: TripPlan) => void;
  onSave: () => void;
  saved: boolean;
  preferred: string[];
};

export function PlannerView({
  trip,
  setTrip,
  onSave,
  saved,
  preferred,
  photos,
  userId,
  onOpenSaved,
}: Props) {
  return (
    <main className={`page-shell ${s.layout}`}>
      <NearieChat
        onOpenSaved={onOpenSaved}
        photos={photos}
        userId={userId}
        trip={trip}
        apply={setTrip}
        preferred={preferred}
        onSave={onSave}
        saved={saved}
      />
    </main>
  );
}
