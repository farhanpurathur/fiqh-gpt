import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Crosshair, Link2, Loader2, MapPin, Route } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  computeTrip,
  locateMe,
  readMapsLink,
  searchPlaces,
  type TravelPoint,
  type TripResult,
} from "@/lib/travel.functions";
import { cn } from "@/lib/utils";

type Props = {
  onConfirm: (trip: TripResult) => void;
  onSkip: () => void;
};

function newToken(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Math.random()).slice(2);
}

function PlaceField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: TravelPoint | null;
  onChange: (point: TravelPoint | null) => void;
}) {
  const suggest = useServerFn(searchPlaces);
  const [text, setText] = useState(value?.label ?? "");
  const [options, setOptions] = useState<{ placeId: string; label: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const token = useRef(newToken());
  const latest = useRef(0);

  useEffect(() => {
    setText(value?.label ?? "");
  }, [value?.label]);

  useEffect(() => {
    if (!open || text.trim().length < 3 || text === value?.label) {
      setOptions([]);
      return;
    }
    const id = ++latest.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await suggest({ data: { query: text, sessionToken: token.current } });
        if (id === latest.current) setOptions(results);
      } catch (error) {
        if (id === latest.current) {
          setOptions([]);
          toast.error((error as Error).message);
        }
      } finally {
        if (id === latest.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [text, open]);

  return (
    <div className="relative">
      <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </label>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3">
        <MapPin className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={text}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
            if (value) onChange(null);
          }}
          className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {loading ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : null}
      </div>

      {open && options.length > 0 ? (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          {options.map((option) => (
            <li key={option.placeId}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange({ label: option.label, placeId: option.placeId });
                  setText(option.label);
                  setOpen(false);
                  setOptions([]);
                  token.current = newToken();
                }}
                className="block w-full px-3 py-2 text-start text-sm hover:bg-surface"
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function TravelCard({ onConfirm, onSkip }: Props) {
  const distance = useServerFn(computeTrip);
  const locate = useServerFn(locateMe);
  const readLink = useServerFn(readMapsLink);

  const [origin, setOrigin] = useState<TravelPoint | null>(null);
  const [destination, setDestination] = useState<TravelPoint | null>(null);
  const [link, setLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [busy, setBusy] = useState<"none" | "trip" | "locate" | "link">("none");
  const [trip, setTrip] = useState<TripResult | null>(null);

  async function useMyLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("This device cannot share its location.");
      return;
    }
    setBusy("locate");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const point = await locate({
            data: { lat: position.coords.latitude, lng: position.coords.longitude },
          });
          setOrigin(point);
        } catch (error) {
          toast.error((error as Error).message);
        } finally {
          setBusy("none");
        }
      },
      () => {
        setBusy("none");
        toast.error("Location permission was declined.");
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  async function importLink() {
    if (!link.trim()) return;
    setBusy("link");
    try {
      const result = await readLink({ data: { url: link } });
      if (result.origin) setOrigin(result.origin);
      if (result.destination) setDestination(result.destination);
      if (!result.origin && !result.destination) {
        toast.error("No places could be read from that link.");
      } else if (!result.origin) {
        toast.info("Only the destination was in that link — add the departure point.");
      }
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy("none");
    }
  }

  async function calculate() {
    if (!origin || !destination) {
      toast.error("Pick both a departure and an arrival place.");
      return;
    }
    setBusy("trip");
    try {
      const result = await distance({ data: { origin, destination } });
      setTrip(result);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy("none");
    }
  }

  return (
    <div className="rounded-2xl border border-primary/30 bg-card p-4">
      <div className="mb-3 flex items-start gap-2">
        <Route className="mt-0.5 size-4 shrink-0 text-primary" />
        <div>
          <p className="text-sm font-semibold">This looks like a question about travel</p>
          <p className="text-[13px] text-muted-foreground">
            Tell me where the journey starts and ends. The distance decides whether you count as a
            traveller (musafir), so the ruling changes with it.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <PlaceField
          label="Departure"
          placeholder="Search a town, mosque or address"
          value={origin}
          onChange={setOrigin}
        />
        <PlaceField
          label="Arrival"
          placeholder="Search the destination"
          value={destination}
          onChange={setDestination}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={useMyLocation} disabled={busy !== "none"}>
          {busy === "locate" ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}
          Use my location
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setShowLink((v) => !v)}
          disabled={busy !== "none"}
        >
          <Link2 className="size-4" />
          Paste a Google Maps route
        </Button>
      </div>

      {showLink ? (
        <div className="mt-2 flex gap-2">
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="https://maps.app.goo.gl/… or a full Maps directions link"
            className="h-10 flex-1 rounded-xl border border-border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground"
          />
          <Button type="button" size="sm" variant="secondary" onClick={importLink} disabled={busy !== "none"}>
            {busy === "link" ? <Loader2 className="size-4 animate-spin" /> : "Read"}
          </Button>
        </div>
      ) : null}

      {trip ? (
        <div className="mt-3 rounded-xl bg-surface p-3 text-sm">
          <p className="font-medium">
            {trip.distanceKm} km ({trip.distanceMiles} miles)
            {trip.durationMinutes !== null
              ? ` — roughly ${Math.floor(trip.durationMinutes / 60)}h ${trip.durationMinutes % 60}m by road`
              : ""}
          </p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {trip.origin.label} → {trip.destination.label}
            {trip.mode === "straight-line" ? " (straight-line estimate, no road route found)" : ""}
          </p>
        </div>
      ) : null}

      <div className={cn("mt-4 flex flex-wrap gap-2")}>
        {trip ? (
          <Button type="button" size="sm" onClick={() => onConfirm(trip)}>
            Continue with this distance
          </Button>
        ) : (
          <Button type="button" size="sm" onClick={calculate} disabled={busy !== "none"}>
            {busy === "trip" ? <Loader2 className="size-4 animate-spin" /> : null}
            Calculate distance
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" onClick={onSkip} disabled={busy !== "none"}>
          Answer without a distance
        </Button>
      </div>
    </div>
  );
}
