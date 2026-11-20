import { NearieChat } from "./nearie-chat";
import type { TripOrigin, TripPlan } from "@/lib/neareast-trip";
import s from "./nearie.module.css";

type Props = {
  onOpenSaved: () => void;
  photos: import("@/lib/neareast-data").Photo[];
  places: import("@/lib/neareast-api").Place[];
  userId: string;
  trip: TripPlan;
  setTrip: (trip: TripPlan) => void;
  onSave: () => void;
  saved: boolean;
  preferred: string[];
  onOpenPhoto: (photo: import("@/lib/neareast-data").Photo) => void;
  onToggleTrip: (photo: import("@/lib/neareast-data").Photo) => void;
  tripOrigin: TripOrigin;
  onTripBound: () => void;
};

export function PlannerView({
  trip,
  setTrip,
  onSave,
  saved,
  preferred,
  photos,
  places,
  userId,
  onOpenSaved,
  onOpenPhoto,
  onToggleTrip,
  tripOrigin,
  onTripBound,
}: Props) {
  return (
    <main className={`page-shell ${s.layout}`}>
      <NearieChat
        onOpenSaved={onOpenSaved}
        photos={photos}
        places={places}
        userId={userId}
        trip={trip}
        apply={setTrip}
        preferred={preferred}
        onSave={onSave}
        saved={saved}
        onOpenPhoto={onOpenPhoto}
        onToggleTrip={onToggleTrip}
        tripOrigin={tripOrigin}
        onTripBound={onTripBound}
      />
    </main>
  );
}
